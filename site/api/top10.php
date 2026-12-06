<?php
/**
 * Top 10 Drivers posters (2026-12-05): the weekly posters, newest first, for
 * every Railroad Union member.
 *
 * GET              -> { posters: [{ id, from, to, hours, shifts, drivers, leader, video, still, gif }] }
 * GET ?asset=NAME  -> a poster file (mp4 / jpg / gif), with byte ranges so
 *                     Safari and iPad can play the video.
 *
 * The posters name real members, so they live in <data>/top10/ (not the web
 * root or the public repo) and are served only after the Discord role check.
 * tools/top10-weekly.sh adds each new week and updates manifest.json.
 */
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

$viewer = rr_require_viewer();
$perms  = rr_permissions($viewer);
if (empty($perms['canSeeTop10'])) {
    rr_fail('The Top 10 posters are for members of the Railroad Union.', 403);
}

$dir = rr_data_dir() . '/top10';

if (isset($_GET['asset'])) {
    $name = (string)$_GET['asset'];
    if (!preg_match('/^top10-\d{4}-\d{2}-\d{2}\.(mp4|jpg|gif)$/', $name)) rr_fail('No such poster.', 404);
    $path = $dir . '/' . $name;
    if (!is_file($path)) rr_fail('No such poster.', 404);
    $types = ['mp4' => 'video/mp4', 'jpg' => 'image/jpeg', 'gif' => 'image/gif'];
    $ext  = pathinfo($name, PATHINFO_EXTENSION);
    $size = filesize($path);
    $start = 0; $end = $size - 1;
    header('Content-Type: ' . $types[$ext]);
    header('Accept-Ranges: bytes');
    header('Cache-Control: private, max-age=604800');
    header('X-Content-Type-Options: nosniff');
    if (isset($_GET['download'])) {
        header('Content-Disposition: attachment; filename="Top 10 Drivers ' . substr($name, 6, 10) . '.' . $ext . '"');
    }
    if (preg_match('/^bytes=(\d*)-(\d*)$/', (string)($_SERVER['HTTP_RANGE'] ?? ''), $m) && ($m[1] !== '' || $m[2] !== '')) {
        if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); }
        else { $start = (int)$m[1]; if ($m[2] !== '') $end = min((int)$m[2], $size - 1); }
        if ($start > $end || $start >= $size) {
            http_response_code(416); header("Content-Range: bytes */$size"); exit;
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    header('Content-Length: ' . ($end - $start + 1));
    $fh = fopen($path, 'rb');
    fseek($fh, $start);
    $left = $end - $start + 1;
    while ($left > 0 && !feof($fh)) {
        $chunk = fread($fh, (int)min(262144, $left));
        if ($chunk === false) break;
        echo $chunk; $left -= strlen($chunk);
        flush();
    }
    fclose($fh);
    exit;
}

$list = is_file($dir . '/manifest.json')
    ? json_decode((string)file_get_contents($dir . '/manifest.json'), true)
    : [];
$out = [];
foreach ((array)$list as $p) {
    if (!is_array($p) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($p['from'] ?? ''))) continue;
    $base = 'top10-' . $p['from'];
    if (!is_file("$dir/$base.mp4")) continue;
    $out[] = [
        'id'      => $p['from'],
        'from'    => (string)$p['from'],
        'to'      => (string)($p['to'] ?? ''),
        'hours'   => (float)($p['hours'] ?? 0),
        'shifts'  => (int)($p['shifts'] ?? 0),
        'drivers' => (int)($p['drivers'] ?? 0),
        'leader'  => (string)($p['leader'] ?? ''),
        'video'   => "$base.mp4",
        'still'   => is_file("$dir/$base.jpg") ? "$base.jpg" : '',
        'gif'     => is_file("$dir/$base.gif") ? "$base.gif" : '',
    ];
}
usort($out, function ($a, $b) { return strcmp($b['from'], $a['from']); });
rr_json(['ok' => true, 'posters' => $out]);
