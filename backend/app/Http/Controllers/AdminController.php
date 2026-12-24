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
        $query = $request->user()->map->households()->when($q !== '', function ($query) use ($q) {
            $query->where(fn ($match) => $match->where('name', 'like', "%$q%")->orWhereJsonContains('numbers', $q));
        })->when($zone !== '', fn ($query) => $query->where('area', $zone));
        $total = (clone $query)->count();
        $missing = (clone $query)->whereJsonLength('numbers', 0)->count();
        $rows = $query->when($location !== '', fn ($query) =>
            $query->whereJsonLength('numbers', $location === 'mapped' ? '>' : '=', 0)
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
        foreach (auth()->user()->map->households()->orderBy('id')->get(['numbers', 'name', 'road', 'area']) as $row) {
            foreach ($row->numbers as $number) {
                $residents[$number] ??= implode(' · ', array_filter([
                    'Hộ: '.$row->name, $row->road ? 'Đường '.$row->road : null, $row->area,
                ]));
            }
        }
        return view('household-form', ['item' => $household, 'parcels' => auth()->user()->map->parcels()->get(), 'residents' => $residents]);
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
            $existing = $map->parcels()->whereIn('number', $data['numbers'])->lockForUpdate()->get()->keyBy('number');
            foreach ($shapes as $shape) {
                $number = $shape['number'];
                if (!in_array($number, $data['numbers'], true) || !array_is_list($shape['points'])) {
                    throw ValidationException::withMessages(['shapes' => 'Hình vẽ không khớp với số nhà.']);
                }
                $points = array_map(fn ($xy) => [(float) $xy[0], (float) $xy[1]], $shape['points']);
                Parcel::validateCorners($points);
                $parcel = $existing->get($number) ?? $map->parcels()->make(['number' => $number]);
                if ($parcel->landmark) {
                    throw ValidationException::withMessages(['numbers' => 'Không thể sửa địa điểm công cộng.']);
                }
                $parcel->points = $points;
                $parcel->save();
                $existing->put($number, $parcel);
            }
            foreach ($data['numbers'] as $number) {
                if (!$existing->has($number) || $existing[$number]->landmark) {
                    throw ValidationException::withMessages(['numbers.0' => "Hãy vẽ đủ 4 góc cho nhà số $number hoặc chọn số nhà dân đã có."]);
                }
            }
            ($household ?? $map->households()->make())->fill($data)->save();
        });
        return redirect()->route('households.index', $request->only('q', 'page', 'location', 'zone'))->with('status', 'Đã lưu hộ dân.');
    }

    public function destroy(Request $request, Household $household)
    {
        $household->delete();
        return redirect()->route('households.index', $request->only('q', 'page', 'location', 'zone'))->with('status', 'Đã xóa hộ dân.');
    }
}
