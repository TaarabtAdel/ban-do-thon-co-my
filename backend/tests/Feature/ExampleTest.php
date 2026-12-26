<?php

namespace Tests\Feature;

use App\Models\Household;
use App\Models\User;
use App\Models\Parcel;
use App\Models\VillageMap;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $user = User::factory()->create(['is_admin' => true]);
        $map = VillageMap::sole();
        $map->user_id = $user->id;
        $map->save();
        $plots = [];
        foreach (['1', '2'] as $number) {
            $plots[] = ['number' => $number, 'points' => [[0,0],[1,0],[1,1],[0,1]], 'landmark' => false, 'properties' => null];
        }
        foreach ($plots as $plot) {
            Parcel::unassigned($map, $plot);
        }
        return $user;
    }

    public function test_create_map_account(): void
    {
        $this->artisan('map:create new-map owner@example.org')
            ->expectsQuestion('Tên thôn', 'Thôn mới')
            ->expectsQuestion('Địa chỉ đầy đủ', 'Địa chỉ')
            ->expectsQuestion('Kinh độ tâm bản đồ', '107.2')
            ->expectsQuestion('Vĩ độ tâm bản đồ', '17.2')
            ->expectsQuestion('Mật khẩu (12–72 ký tự)', 'test-password')
            ->assertSuccessful();
        $this->post('/quan-tri/login', ['email' => 'owner@example.org', 'password' => 'test-password'])
            ->assertRedirect('/quan-tri');
        $this->get('/quan-tri')->assertSee('Thôn mới');
        $this->getJson('/api?slug=new-map')->assertJsonPath('map.center', [107.2, 17.2])
            ->assertJsonCount(0, 'parcels')->assertJsonMissingPath('map.user_id');
    }

    public function test_seed_preserves_edits_and_does_not_duplicate_records(): void
    {
        $this->admin();
        $this->seed();
        $this->getJson('/api?slug=comy-cuatung')->assertJsonCount(524, 'parcels')
            ->assertJsonCount(487, 'households')->assertJsonCount(2, 'gates')
            ->assertJsonCount(18, 'qrPoints')->assertJsonPath('qrPoints.17.properties.Name', 'Điểm QR 18')
            ->assertJsonCount(10, 'lines.features')->assertJsonPath('pitch.geometry.type', 'Polygon');
        Household::whereNull('parent_id')->where('standalone', false)->first()->update(['name' => 'Edited']);
        $this->seed();
        $this->assertSame('Edited', Household::whereNull('parent_id')->where('standalone', false)->first()->name);
        $this->assertSame(487, Household::whereNull('parent_id')->where('standalone', false)->count());
        $this->assertSame(13, VillageMap::sole()->features()->count());
    }

    public function test_standalone_location_is_searchable_and_editable(): void
    {
        $this->actingAs($this->admin());
        $this->seed();
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasTable('parcels'));
        $this->get('/quan-tri?q=62.1')->assertOk()->assertSee('Hộ bà Tâm');
        $row = Household::where('number', '62.1')->sole();
        $url = '/quan-tri/'.$row->id;
        $this->get($url.'/edit')->assertOk()->assertSee('Sửa địa điểm');
        $this->put($url, ['numbers' => '62.1', 'area' => 'Cổ Mỹ', 'name' => 'Điểm mới'])
            ->assertSessionHasNoErrors();
        $this->assertSame('Điểm mới', $row->fresh()->properties['Name']);
        $this->post('/quan-tri', ['name' => 'Hộ khác', 'area' => 'Cổ Mỹ', 'numbers' => '62.1'])
            ->assertSessionHasErrors('numbers.0');
        $this->delete($url)->assertRedirect('/quan-tri');
        $this->assertFalse(VillageMap::sole()->parcels()->contains('number', '62.1'));
    }

    public function test_duplicate_number_is_rejected_on_create_and_update(): void
    {
        $this->actingAs($this->admin());
        $data = ['name' => 'A', 'area' => 'Cổ Mỹ', 'numbers' => '1'];
        $this->post('/quan-tri', $data)->assertSessionHasNoErrors();
        $first = Household::where('name', 'A')->sole();
        $this->put('/quan-tri/'.$first->id, $data)->assertSessionHasNoErrors();
        $this->post('/quan-tri', ['name' => 'B'] + $data)->assertSessionHasErrors('numbers');
        $this->post('/quan-tri', ['name' => 'B', 'numbers' => '2'] + $data)->assertSessionHasNoErrors();
        $second = Household::where('name', 'B')->sole();
        $this->put('/quan-tri/'.$second->id, ['numbers' => '2,1'] + $data)->assertSessionHasErrors('numbers');
        $this->assertSame(['2'], $second->fresh()->numbers);
        $this->assertCount(2, VillageMap::sole()->parcels());
    }

    public function test_map_isolation(): void
    {
        $user = $this->admin();
        $other = new VillageMap;
        $other->slug = 'other';
        $other->user_id = User::factory()->create(['is_admin' => true])->id;
        $other->name = $other->address = 'Other';
        $other->center = [0, 0];
        $other->save();
        $row = $other->households()->create(['name' => 'Other family', 'area' => 'B', 'number' => '1', 'points' => [], 'landmark' => false, 'properties' => null]);
        $this->getJson('/api')->assertStatus(422);
        $this->getJson('/api?slug=missing')->assertNotFound();
        $this->getJson('/api?slug=other')->assertJsonCount(1, 'parcels')->assertJsonPath('households.0.name', $row->name);
        $this->getJson('/api?slug=comy-cuatung')->assertJsonCount(2, 'parcels')->assertJsonCount(0, 'households');
        $this->actingAs($user)->get('/quan-tri')->assertOk()->assertDontSee($row->name);
        $url = '/quan-tri/'.$row->id;
        $this->get($url.'/edit')->assertNotFound();
        $this->put($url, ['name' => 'Changed', 'area' => 'A'])->assertNotFound();
        $this->delete($url)->assertNotFound();
        $this->assertSame('Other family', $row->fresh()->name);
    }

    public function test_only_admins_can_manage_households(): void
    {
        $this->get('/quan-tri')->assertRedirect('/quan-tri/login');
        $this->post('/quan-tri/backup')->assertRedirect('/quan-tri/login');
        $this->post('/quan-tri')->assertRedirect('/quan-tri/login');
        $user = User::factory()->create();
        $this->post('/quan-tri/login', ['email' => $user->email, 'password' => 'password'])->assertSessionHasErrors();
        $this->actingAs($user)->get('/quan-tri')->assertForbidden();
        $this->post('/quan-tri/backup')->assertForbidden();
    }

    public function test_admin_can_manage_households_and_map_updates(): void
    {
        $user = $this->admin();
        $this->post('/quan-tri/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/quan-tri');
        $data = ['name' => 'Nguyễn Văn A', 'area' => 'Cổ Mỹ'];
        $this->post('/quan-tri', $data + ['numbers' => '99999'])->assertSessionHasErrors('numbers.0');
        $this->post('/quan-tri', $data + ['numbers' => '1, 2'])->assertRedirect('/quan-tri');
        $id = Household::whereNull('parent_id')->where('standalone', false)->sole()->id;
        $this->get('/quan-tri?q=2')->assertSee($data['name']);
        $this->get('/quan-tri')->assertSee('/quan-tri/create')->assertSee('Sao lưu SQL')->assertDontSee('id="parcel-map"', false);
        $this->get('/quan-tri/create')->assertSee('Thêm hộ dân')->assertSee('id="parcel-map"', false)->assertDontSee('Tìm hộ');
        $this->get('/quan-tri/'.$id)->assertRedirect('/quan-tri/'.$id.'/edit');
        $this->get('/quan-tri/'.$id.'/edit?q=2')->assertSee('Sửa hộ dân')->assertSee('id="parcel-map"', false)->assertSee('/quan-tri?q=2');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonPath('households.0.numbers', ['1', '2']);
        $this->assertSame($id, Household::where('number', '2')->sole()->parent_id);
        $this->put('/quan-tri/'.$id, $data + ['numbers' => '2,1'])->assertSessionHasNoErrors();
        $this->assertSame('2', Household::findOrFail($id)->number);
        $this->getJson('/api?slug=comy-cuatung')->assertJsonPath('households.0.numbers', ['2', '1']);
        $this->put('/quan-tri/'.$id, $data)->assertRedirect('/quan-tri');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonPath('households.0.numbers', []);
        $this->delete('/quan-tri/'.$id)->assertRedirect('/quan-tri');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonPath('households', []);
        $this->post('/quan-tri/logout')->assertRedirect('/quan-tri/login');
        $this->assertGuest();
    }

    public function test_four_corners_create_and_update_a_parcel_atomically(): void
    {
        $this->actingAs($this->admin());
        $data = ['name' => 'Hộ thử', 'area' => 'Cổ Mỹ', 'numbers' => '99999'];
        $points = [[107.01, 17.01], [107.02, 17.01], [107.02, 17.02], [107.01, 17.02]];
        $payload = fn ($xy) => $data + ['shapes' => json_encode([['number' => '99999', 'points' => $xy]])];
        $this->post('/quan-tri', $payload(array_slice($points, 1)))->assertSessionHasErrors('shapes.0.points');
        $this->post('/quan-tri', $payload($points))->assertRedirect('/quan-tri');
        $path = '/quan-tri/'.Household::whereNull('parent_id')->where('standalone', false)->sole()->id;
        $this->put($path, $payload([$points[0], $points[2], $points[1], $points[3]]))->assertSessionHasErrors('shapes');
        $this->put($path, $payload(array_fill(0, 4, $points[0])))->assertSessionHasErrors('shapes');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonFragment(['points' => $points]);
        $points[0] = [107.011, 17.011];
        $this->put($path, $payload($points))->assertRedirect('/quan-tri');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonFragment(['points' => $points]);
    }
}
