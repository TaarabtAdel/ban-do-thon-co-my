<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\BackupController;
use Illuminate\Support\Facades\Route;

Route::redirect('/', '/quan-tri');
Route::view('/quan-tri/login', 'login')->name('login');
Route::post('/quan-tri/login', [AdminController::class, 'login'])->middleware('throttle:5,1');
Route::middleware(['auth', 'can:admin'])->prefix('quan-tri')->group(function () {
    Route::post('backup', BackupController::class)->middleware('throttle:5,1')->name('admin.backup');
    Route::post('logout', [AdminController::class, 'logout']);
    Route::get('/', [AdminController::class, 'index'])->name('households.index');
    Route::get('/create', [AdminController::class, 'create'])->name('households.create');
    Route::get('/{household}/edit', [AdminController::class, 'edit'])->name('households.edit');
    Route::get('/{household}', fn ($household) => redirect()->route('households.edit', $household))->whereNumber('household');
    Route::post('/', [AdminController::class, 'save'])->name('households.store');
    Route::put('/{household}', [AdminController::class, 'save'])->name('households.update');
    Route::delete('/{household}', [AdminController::class, 'destroy'])->name('households.destroy');
});
