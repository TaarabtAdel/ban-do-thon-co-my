<?php

namespace Tests\Feature;

use App\Models\Household;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admins_can_manage_households(): void
    {
        $this->get('/admin')->assertRedirect('/login');
        $this->post('/admin/backup')->assertRedirect('/login');
        $this->post('/admin')->assertRedirect('/login');
        $user = User::factory()->create();
        $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertSessionHasErrors();
        $this->actingAs($user)->get('/admin')->assertForbidden();
        $this->post('/admin/backup')->assertForbidden();
    }

    public function test_admin_can_manage_households_and_map_updates(): void
    {
        $user = User::factory()->create(['is_admin' => true]);
        $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/admin');
        $data = ['name' => 'Nguyễn Văn A', 'area' => 'Cổ Mỹ'];
        $this->post('/admin', $data + ['numbers' => '99999'])->assertSessionHasErrors('numbers.0');
        $this->post('/admin', $data + ['numbers' => '1, 2'])->assertRedirect('/admin');
        $id = Household::sole()->id;
        $this->get('/admin?q=2')->assertSee($data['name']);
        $this->get('/admin')->assertSee('/admin/create')->assertSee('Sao lưu SQL')->assertDontSee('id="parcel-map"', false);
        $this->get('/admin/create')->assertSee('Thêm hộ dân')->assertSee('id="parcel-map"', false)->assertDontSee('Tìm hộ');
        $this->get('/admin/'.$id)->assertRedirect('/admin/'.$id.'/edit');
        $this->get('/admin/'.$id.'/edit?q=2')->assertSee('Sửa hộ dân')->assertSee('id="parcel-map"', false)->assertSee('/admin?q=2');
        $this->getJson('/api/households')->assertJsonPath('0.numbers', ['1', '2']);
        $this->put('/admin/'.$id, $data)->assertRedirect('/admin');
        $this->getJson('/api/households')->assertJsonPath('0.numbers', []);
        $this->delete('/admin/'.$id)->assertRedirect('/admin');
        $this->getJson('/api/households')->assertExactJson([]);
        $this->post('/admin/logout')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_four_corners_create_and_update_a_parcel_atomically(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $data = ['name' => 'Hộ thử', 'area' => 'Cổ Mỹ', 'numbers' => '99999'];
        $points = [[107.01, 17.01], [107.02, 17.01], [107.02, 17.02], [107.01, 17.02]];
        $payload = fn ($xy) => $data + ['shapes' => json_encode([['number' => '99999', 'points' => $xy]])];
        $this->post('/admin', $payload(array_slice($points, 1)))->assertSessionHasErrors('shapes.0.points');
        $this->post('/admin', $payload($points))->assertRedirect('/admin');
        $path = '/admin/'.Household::sole()->id;
        $this->put($path, $payload([$points[0], $points[2], $points[1], $points[3]]))->assertSessionHasErrors('shapes');
        $this->put($path, $payload(array_fill(0, 4, $points[0])))->assertSessionHasErrors('shapes');
        $this->getJson('/api/households?map=1')->assertJsonFragment(['points' => $points]);
        $points[0] = [107.011, 17.011];
        $this->put($path, $payload($points))->assertRedirect('/admin');
        $this->getJson('/api/households?map=1')->assertJsonFragment(['points' => $points]);
    }
}
