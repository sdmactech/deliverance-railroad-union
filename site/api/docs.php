<?php
/**
 * Documents (Mac, 2026-12-05): the Railroad Rules, how to post duty times,
 * and the track map, for every Railroad Union member.
 *
 * GET              -> { docs: [{ id, title, summary, html }] }
 * GET ?asset=NAME  -> an image the documents use (e.g. the track map)
 *
 * The content is NOT in the public repo or the web root: it names real
 * members, and it is for union members only. It lives in <data>/docs/
 * (manifest.json, one .html fragment per document, assets/), written by the
 * office, and is served here only after the Discord role check.
 */
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

$viewer = rr_require_viewer();
$perms  = rr_permissions($viewer);
if (empty($perms['canSeeDocs'])) {
    rr_fail('Documents are for members of the Railroad Union.', 403);
}

$dir = rr_data_dir() . '/docs';

// --- images -------------------------------------------------------------
if (isset($_GET['asset'])) {
    $name = (string)$_GET['asset'];
    // A bare file name with a known image extension: no paths, no dot-files.
    if (!preg_match('/^[a-z0-9][a-z0-9._-]{0,80}\.(webp|png|jpe?g)$/i', $name)) {
        rr_fail('No such document image.', 404);
    }
    $path = $dir . '/assets/' . $name;
    if (!is_file($path)) rr_fail('No such document image.', 404);
    $types = ['webp' => 'image/webp', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg'];
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    header('Content-Type: ' . $types[$ext]);
    header('Content-Length: ' . filesize($path));
    // Members only, so never in a shared cache; the browser may keep it a day.
    header('Cache-Control: private, max-age=86400');
    header('X-Content-Type-Options: nosniff');
    readfile($path);
    exit;
}

// --- the documents --------------------------------------------------------
$manifest = is_file($dir . '/manifest.json')
    ? json_decode((string)file_get_contents($dir . '/manifest.json'), true)
    : null;
if (!is_array($manifest)) {
    rr_json(['ok' => true, 'docs' => []]);
}

$docs = [];
foreach ($manifest as $d) {
    if (!is_array($d)) continue;
    $id   = (string)($d['id'] ?? '');
    $file = basename((string)($d['file'] ?? ''));
    if (!preg_match('/^[a-z0-9-]{1,40}$/', $id) || !preg_match('/^[a-z0-9-]{1,60}\.html$/', $file)) continue;
    $path = $dir . '/' . $file;
    if (!is_file($path)) continue;
    $docs[] = [
        'id'      => $id,
        'title'   => (string)($d['title'] ?? $id),
        'summary' => (string)($d['summary'] ?? ''),
        // Office-authored HTML from the data directory (not user input).
        'html'    => (string)file_get_contents($path),
    ];
}
rr_json(['ok' => true, 'docs' => $docs]);
