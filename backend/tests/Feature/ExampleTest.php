<?php

namespace Tests\Feature;

use App\Models\Household;
use App\Models\User;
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
        foreach (['1', '2'] as $number) {
            $map->parcels()->create(['number' => $number, 'points' => [[0,0],[1,0],[1,1],[0,1]]]);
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
            ->assertJsonCount(10, 'lines.features')->assertJsonPath('pitch.geometry.type', 'Polygon');
        Household::first()->update(['name' => 'Edited']);
        $this->seed();
        $this->assertSame('Edited', Household::first()->name);
        $this->assertSame(487, Household::count());
        $this->assertSame(13, VillageMap::sole()->features()->count());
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
        $other->parcels()->create(['number' => '1', 'points' => []]);
        $row = $other->households()->create(['name' => 'Other family', 'area' => 'B', 'numbers' => ['1']]);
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
        $id = Household::sole()->id;
        $this->get('/quan-tri?q=2')->assertSee($data['name']);
        $this->get('/quan-tri')->assertSee('/quan-tri/create')->assertSee('Sao lưu SQL')->assertDontSee('id="parcel-map"', false);
        $this->get('/quan-tri/create')->assertSee('Thêm hộ dân')->assertSee('id="parcel-map"', false)->assertDontSee('Tìm hộ');
        $this->get('/quan-tri/'.$id)->assertRedirect('/quan-tri/'.$id.'/edit');
        $this->get('/quan-tri/'.$id.'/edit?q=2')->assertSee('Sửa hộ dân')->assertSee('id="parcel-map"', false)->assertSee('/quan-tri?q=2');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonPath('households.0.numbers', ['1', '2']);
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
        $path = '/quan-tri/'.Household::sole()->id;
        $this->put($path, $payload([$points[0], $points[2], $points[1], $points[3]]))->assertSessionHasErrors('shapes');
        $this->put($path, $payload(array_fill(0, 4, $points[0])))->assertSessionHasErrors('shapes');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonFragment(['points' => $points]);
        $points[0] = [107.011, 17.011];
        $this->put($path, $payload($points))->assertRedirect('/quan-tri');
        $this->getJson('/api?slug=comy-cuatung')->assertJsonFragment(['points' => $points]);
    }
}
