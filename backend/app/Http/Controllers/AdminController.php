<?php

namespace App\Http\Controllers;

use App\Models\Household;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use App\Models\Parcel;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AdminController extends Controller
{
    public function login(Request $request)
    {
        $credentials = $request->validate(['email' => 'required|email', 'password' => 'required|string']);
        if (!Auth::attempt($credentials + ['is_admin' => true, fn ($query) => $query->has('map')])) {
            return back()->withErrors(['email' => 'Email hoặc mật khẩu không đúng.'])->onlyInput('email');
        }
        $request->session()->regenerate();
        return redirect('/quan-tri');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect('/quan-tri/login');
    }

    public function index(Request $request)
    {
        $q = trim((string) $request->string('q'));
        $zone = trim((string) $request->string('zone'));
        $filter = (string) $request->string('location');
        $location = in_array($filter, ['mapped', 'missing'], true) ? $filter : '';
        $zones = $request->user()->map->households()->distinct()->orderBy('area')->pluck('area');
        $query = $request->user()->map->households()->whereNull('parent_id')->with('additionalNumbers')
            ->when($q !== '', function ($query) use ($q) {
                $query->where(function ($match) use ($q) {
                    $match->where('name', 'like', "%$q%")->orWhere('number', $q)
                        ->orWhere('properties->Name', 'like', "%$q%")
                        ->orWhereHas('additionalNumbers', fn ($child) => $child->where(fn ($sub) =>
                            $sub->where('number', $q)->orWhere('properties->Name', 'like', "%$q%")));
                });
            })->when($zone !== '', fn ($query) => $query->where('area', $zone));
        $total = (clone $query)->count();
        $missing = (clone $query)->whereNull('number')->count();
        $rows = $query->when($location !== '', fn ($query) =>
            $query->whereNull('number', 'and', $location === 'mapped')
        )->latest('id')->paginate(20)->withQueryString();
        if ($rows->currentPage() > $rows->lastPage()) {
            return redirect($rows->url($rows->lastPage()));
        }

        return view('admin', compact('rows', 'q', 'zone', 'zones', 'location', 'total', 'missing'));
    }

    public function create()
    {
        return $this->edit(new Household);
    }

    public function edit(Household $household)
    {
        $residents = [];
        foreach (auth()->user()->map->households()->where('standalone', false)->whereNotNull('number')->get(['number', 'name', 'road', 'area']) as $row) {
            $residents[$row->number] = implode(' · ', array_filter([
                    'Hộ: '.$row->name, $row->road ? 'Đường '.$row->road : null, $row->area,
                ]));
        }
        $parcels = auth()->user()->map->parcels()->map(function ($plot) use ($household) {
            if (in_array($plot['number'], $household->numbers ?? [], true)) {
                $plot['landmark'] = false;
            }
            return $plot;
        });
        return view('household-form', ['item' => $household, 'parcels' => $parcels, 'residents' => $residents]);
    }

    public function save(Request $request, ?Household $household = null)
    {
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'area' => 'required|string|max:100',
            'road' => 'nullable|string|max:100',
            'numbers' => 'nullable|string|max:500',
            'shapes' => 'nullable|string|json|max:50000',
        ]);
        $data['numbers'] = preg_split('/[\s,]+/', $data['numbers'] ?? '', -1, PREG_SPLIT_NO_EMPTY);
        $shapes = json_decode($data['shapes'] ?? '[]', true);
        unset($data['shapes']);
        $input = ['numbers' => $data['numbers'], 'shapes' => $shapes];
        $rules = ['distinct', 'string', 'regex:/^\d{1,16}(?:\.\d{1,10})?$/D'];
        validator($input, [
            'numbers.*' => $rules,
            'shapes' => 'array',
            'shapes.*.number' => ['required', ...$rules],
            'shapes.*.points' => 'required|array|size:4',
            'shapes.*.points.*' => 'required|array|size:2',
            'shapes.*.points.*.0' => 'required|numeric|between:-180,180',
            'shapes.*.points.*.1' => 'required|numeric|between:-90,90',
        ], ['numbers.*.distinct' => 'Số nhà bị lặp.',
            'shapes.*.points.size' => 'Vui lòng chọn đủ 4 góc nhà.'])->validate();

        $map = $request->user()->map;
        DB::transaction(function () use ($map, $data, $household, $shapes) {
            $map->newQuery()->lockForUpdate()->findOrFail($map->id);
            $row = $household ? $map->households()->findOrFail($household->id) : $map->households()->make();
            $other = $map->households()->where('standalone', false)
                ->whereIn('number', array_diff($data['numbers'], $row->numbers))->first();
            if ($other) {
                throw ValidationException::withMessages(['numbers' => "Số nhà $other->number đã thuộc hộ $other->name."]);
            }
            $existing = $map->parcels()->keyBy('number');
            $landmark = $row->standalone && $row->landmark;
            if ($landmark && $row->numbers !== $data['numbers']) {
                throw ValidationException::withMessages(['numbers' => 'Giữ nguyên số của địa điểm.']);
            }
            foreach ($shapes as $shape) {
                $number = $shape['number'];
                if (!in_array($number, $data['numbers'], true) || !array_is_list($shape['points'])) {
                    throw ValidationException::withMessages(['shapes' => 'Hình vẽ không khớp với số nhà.']);
                }
                $points = array_map(fn ($xy) => [(float) $xy[0], (float) $xy[1]], $shape['points']);
                Parcel::validateCorners($points);
                $parcel = $existing->get($number) ?? ['number' => $number, 'landmark' => false, 'properties' => null];
                if ($parcel['landmark'] && !in_array($number, $row->numbers ?? [], true)) {
                    throw ValidationException::withMessages(['numbers' => 'Không thể sửa địa điểm công cộng.']);
                }
                $parcel['points'] = $points;
                $existing->put($number, $parcel);
            }
            foreach ($data['numbers'] as $number) {
                if (!$existing->has($number) || ($existing[$number]['landmark'] && !in_array($number, $row->numbers ?? [], true))) {
                    throw ValidationException::withMessages(['numbers.0' => "Hãy vẽ đủ 4 góc cho nhà số $number hoặc chọn số nhà dân đã có."]);
                }
            }
            if ($landmark) {
                $plot = $existing[$row->numbers[0]];
                $plot['properties']['Name'] = $data['name'];
                unset($data['numbers']);
                $row->update($data + $plot);
                return;
            }
            Parcel::assign($map, $row, $data, $existing->all());
        });
        return redirect()->route('households.index', $request->only('q', 'page', 'location', 'zone'))->with('status', 'Đã lưu thay đổi.');
    }

    public function destroy(Request $request, Household $household)
    {
        $map = $request->user()->map;
        DB::transaction(function () use ($map, $household) {
            $map->newQuery()->lockForUpdate()->findOrFail($map->id);
            $row = $map->households()->findOrFail($household->id);
            $plots = $row->standalone ? [] : $map->parcels()->whereInStrict('number', $row->numbers);
            $row->additionalNumbers()->delete();
            $row->delete();
            foreach ($plots as $plot) {
                Parcel::unassigned($map, $plot);
            }
        });
        return redirect()->route('households.index', $request->only('q', 'page', 'location', 'zone'))->with('status', 'Đã xóa bản ghi.');
    }
}
