<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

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

        $dump = new Process([
            'mysqldump', '--no-defaults', '--protocol=TCP',
            '--host='.$db['host'], '--port='.$db['port'], '--user='.$db['username'],
            '--single-transaction', '--quick', '--skip-lock-tables', '--skip-add-locks',
            '--no-tablespaces', '--set-gtid-purged=OFF', '--default-character-set=utf8mb4',
            '--hex-blob', '--result-file='.stream_get_meta_data($file)['uri'],
            '--no-create-info', '--complete-insert', '--skip-triggers',
            '--where=map_id='.(int) auth()->user()->map->id,
            $db['database'], 'households', 'parcels', 'map_features',
        ], null, ['MYSQL_PWD' => $db['password']]);
        $dump->setTimeout(120);

        try {
            $dump->mustRun();
            $size = fstat($file)['size'];
            if (!$size) {
                throw new \RuntimeException('Empty dump');
            }
        } catch (\Throwable $error) {
            fclose($file);
            Log::error('MySQL backup failed', ['exception' => get_class($error), 'exit' => $dump->getExitCode()]);
            return back()->withErrors(['backup' => 'Không xuất được bản sao lưu. Hãy kiểm tra kết nối MySQL và công cụ mysqldump.']);
        }

        $name = auth()->user()->map->slug.'-'.now('Asia/Ho_Chi_Minh')->format('Y-m-d_H-i-s').'.sql';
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
}
