<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class BackupController extends Controller
{
    public function __invoke()
    {
        $db = DB::connection()->getConfig();
        if ($db['driver'] !== 'mysql') {
            return back()->withErrors(['backup' => 'Chức năng sao lưu SQL yêu cầu MySQL.']);
        }

        // Keep the dump outside the public directory. Closing the handle removes it.
        $file = tmpfile();
        if (!$file) {
            return back()->withErrors(['backup' => 'Không tạo được tệp tạm để sao lưu.']);
        }

        $map = auth()->user()->map;
        try {
            DB::transaction(function () use ($file, $map) {
                $this->write($file, "SET NAMES utf8mb4;\nSTART TRANSACTION;\n");
                foreach (['households', 'parcels', 'map_features'] as $table) {
                    $rows = DB::table($table)->where('map_id', $map->id)->lazyById(200);
                    foreach ($rows as $row) {
                        $values = [];
                        $columns = [];
                        foreach ($row as $column => $value) {
                            $columns[] = '`'.str_replace('`', '``', $column).'`';
                            // Hex encoding preserves JSON and text regardless of SQL escape mode.
                            $values[] = match (true) {
                                $value === null => 'NULL',
                                is_int($value), is_float($value) => (string) $value,
                                default => "CONVERT(X'".bin2hex((string) $value)."' USING utf8mb4)",
                            };
                        }
                        $this->write($file, "INSERT INTO `$table` (".implode(',', $columns)
                            .') VALUES ('.implode(',', $values).");\n");
                    }
                }
                $this->write($file, "COMMIT;\n");
            });
            if (!fflush($file) || !($size = fstat($file)['size'])) {
                throw new RuntimeException('Cannot flush SQL backup');
            }
        } catch (\Throwable $error) {
            fclose($file);
            Log::error('MySQL backup failed', ['map_id' => $map->id, 'exception' => $error]);
            return back()->withErrors(['backup' => 'Không xuất được bản sao lưu. Hãy kiểm tra nhật ký Laravel.']);
        }

        $name = $map->slug.'-'.now('Asia/Ho_Chi_Minh')->format('Y-m-d_H-i-s').'.sql';
        return response()->streamDownload(function () use ($file) {
            try {
                rewind($file);
                fpassthru($file);
            } finally {
                fclose($file);
            }
        }, $name, [
            'Content-Type' => 'application/sql',
            'Content-Length' => $size,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function write($file, string $sql): void
    {
        if (fwrite($file, $sql) !== strlen($sql)) {
            throw new RuntimeException('Incomplete SQL backup');
        }
    }
}
