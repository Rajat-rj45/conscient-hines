<?php

declare(strict_types=1);

// Deploy build: 20260729-1. Update this marker when uploading a fresh cPanel release.

use PHPMailer\PHPMailer\PHPMailer;

ini_set('display_errors', '0');
ini_set('log_errors', '1');
date_default_timezone_set('Asia/Kolkata');

$config = require __DIR__ . '/config/smtp.php';

const USER_ERROR_MESSAGE = 'We could not submit your enquiry. Please call or WhatsApp us.';
const SUCCESS_MESSAGE = 'Thank you. Your enquiry has been submitted.';

class RateLimitException extends RuntimeException
{
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET' && isset($_GET['diagnostics'])) {
        respondWithDiagnostics($config);
    }

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        respond(false, 'Invalid request method.', 405);
    }

    if (isHoneypotFilled($_POST)) {
        respond(true, SUCCESS_MESSAGE, 200);
    }

    enforceRateLimit($config);
    loadPHPMailer();

    $payload = collectPayload($_POST);
    $validated = validateLead($payload);

    sendLeadEmail($config, $validated, $payload);
    respond(true, SUCCESS_MESSAGE, 200);
} catch (InvalidArgumentException $exception) {
    logContactError($config, 'Validation failed', [
        'message' => $exception->getMessage(),
        'ip' => clientIp(),
    ]);

    respond(false, $exception->getMessage(), 422);
} catch (RateLimitException $exception) {
    logContactError($config, 'Rate limit exceeded', [
        'ip' => clientIp(),
    ]);

    respond(false, USER_ERROR_MESSAGE, 429);
} catch (Throwable $exception) {
    logContactError($config, 'Lead form failed', [
        'message' => $exception->getMessage(),
        'file' => basename($exception->getFile()),
        'line' => $exception->getLine(),
        'ip' => clientIp(),
    ]);

    $message = USER_ERROR_MESSAGE;
    if (($config['debug_responses'] ?? false) === true) {
        $message = 'Debug: ' . $exception->getMessage();
    }

    respond(false, $message, 500);
}

function loadPHPMailer(): void
{
    $autoloadPaths = [
        __DIR__ . '/vendor/autoload.php',
        dirname(__DIR__) . '/vendor/autoload.php',
    ];

    foreach ($autoloadPaths as $autoloadPath) {
        if (is_file($autoloadPath)) {
            require_once $autoloadPath;
            break;
        }
    }

    if (class_exists(PHPMailer::class)) {
        return;
    }

    $sourcePaths = [
        __DIR__ . '/PHPMailer/src',
        dirname(__DIR__) . '/PHPMailer/src',
    ];

    foreach ($sourcePaths as $sourcePath) {
        $requiredFiles = [
            $sourcePath . '/Exception.php',
            $sourcePath . '/PHPMailer.php',
            $sourcePath . '/SMTP.php',
        ];

        if (!is_file($requiredFiles[0]) || !is_file($requiredFiles[1]) || !is_file($requiredFiles[2])) {
            continue;
        }

        foreach ($requiredFiles as $file) {
            require_once $file;
        }

        if (class_exists(PHPMailer::class)) {
            return;
        }
    }

    throw new RuntimeException('PHPMailer is not installed.');
}

function respondWithDiagnostics(array $config): void
{
    $token = (string) ($config['diagnostic_token'] ?? '');
    $requestToken = (string) ($_GET['diagnostics'] ?? '');

    if ($token === '' || !hash_equals($token, $requestToken)) {
        http_response_code(404);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'success' => false,
            'message' => 'Not found.',
        ]);
        exit;
    }

    $manualMailerPaths = [
        __DIR__ . '/PHPMailer/src',
        dirname(__DIR__) . '/PHPMailer/src',
    ];
    $autoloadPaths = [
        __DIR__ . '/vendor/autoload.php',
        dirname(__DIR__) . '/vendor/autoload.php',
    ];
    $logPath = (string) ($config['log_path'] ?? '');
    $logDirectory = $logPath !== '' ? dirname($logPath) : '';
    $password = (string) ($config['password'] ?? '');
    $composerAutoloadFound = false;
    $manualPhpMailerFilesFound = false;

    foreach ($autoloadPaths as $autoloadPath) {
        if (is_file($autoloadPath)) {
            $composerAutoloadFound = true;
            break;
        }
    }

    foreach ($manualMailerPaths as $manualMailerPath) {
        if (
            is_file($manualMailerPath . '/Exception.php')
            && is_file($manualMailerPath . '/PHPMailer.php')
            && is_file($manualMailerPath . '/SMTP.php')
        ) {
            $manualPhpMailerFilesFound = true;
            break;
        }
    }

    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => true,
        'checks' => [
            'php_version' => PHP_VERSION,
            'smtp_host' => (string) ($config['host'] ?? ''),
            'smtp_port' => (int) ($config['port'] ?? 0),
            'smtp_encryption' => (string) ($config['encryption'] ?? ''),
            'smtp_username' => (string) ($config['username'] ?? ''),
            'smtp_password_configured' => $password !== '' && $password !== 'CHANGE_THIS_SMTP_PASSWORD',
            'composer_autoload_found' => $composerAutoloadFound,
            'manual_phpmailer_files_found' => $manualPhpMailerFilesFound,
            'recipient_count' => count((array) ($config['to_emails'] ?? [])),
            'log_path' => $logPath,
            'log_directory_exists' => $logDirectory !== '' && is_dir($logDirectory),
            'log_directory_writable' => $logDirectory !== '' && is_dir($logDirectory) && is_writable($logDirectory),
            'rate_limit_max_attempts' => (int) (($config['rate_limit'] ?? [])['max_attempts'] ?? 0),
        ],
    ]);
    exit;
}

function collectPayload(array $post): array
{
    $payload = [];

    foreach ($post as $key => $value) {
        $cleanKey = sanitizeKey((string) $key);

        if ($cleanKey === '') {
            continue;
        }

        $payload[$cleanKey] = sanitizeValue($value);
    }

    return $payload;
}

function validateLead(array $payload): array
{
    $name = trim((string) ($payload['name'] ?? ''));
    $mobile = normalizeMobile((string) ($payload['mobile'] ?? ''));
    $email = trim((string) ($payload['email'] ?? ''));
    $consent = trim((string) ($payload['consent'] ?? ''));

    if (strlen($name) < 2 || strlen($name) > 120) {
        throw new InvalidArgumentException('Please enter your full name.');
    }

    if (!preg_match('/^[6-9]\d{9}$/', $mobile)) {
        throw new InvalidArgumentException('Enter a valid 10-digit Indian mobile number.');
    }

    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new InvalidArgumentException('Please enter a valid email address.');
    }

    if ($consent === '') {
        throw new InvalidArgumentException('Please authorize contact before submitting.');
    }

    return [
        'name' => $name,
        'mobile' => $mobile,
        'email' => $email,
    ];
}

function sendLeadEmail(array $config, array $validated, array $payload): void
{
    $mail = new PHPMailer(true);
    $mail->CharSet = 'UTF-8';
    $mail->Encoding = 'base64';
    $mail->isSMTP();
    $mail->Host = (string) $config['host'];
    $mail->Port = (int) $config['port'];
    $mail->SMTPAuth = true;
    $mail->Username = (string) $config['username'];
    $mail->Password = (string) $config['password'];

    $encryption = strtolower((string) ($config['encryption'] ?? ''));
    if ($encryption === 'tls') {
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    } elseif ($encryption === 'ssl') {
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
    }

    $smtpOptions = (array) ($config['smtp_options'] ?? []);
    if (($smtpOptions['allow_self_signed_certificate'] ?? false) === true) {
        $mail->SMTPOptions = [
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true,
            ],
        ];
    }

    $mail->setFrom((string) $config['from_email'], (string) $config['from_name']);

    foreach ((array) $config['to_emails'] as $recipient) {
        if (filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
            $mail->addAddress($recipient);
        }
    }

    if ($mail->getToAddresses() === []) {
        throw new RuntimeException('No valid recipient configured.');
    }

    if ($validated['email'] !== '') {
        $mail->addReplyTo($validated['email'], $validated['name']);
    }

    $subject = trim((string) ($payload['_subject'] ?? 'New website enquiry'));
    $mail->Subject = sanitizeSubject($subject);
    $mail->isHTML(true);
    $mail->Body = buildHtmlEmail($payload);
    $mail->AltBody = buildPlainTextEmail($payload);
    $mail->send();
}

function buildHtmlEmail(array $payload): string
{
    $rows = '';

    foreach (filterEmailFields($payload) as $label => $value) {
        $rows .= sprintf(
            '<tr><th align="left" style="padding:8px;border:1px solid #ddd;background:#f7f7f7;">%s</th><td style="padding:8px;border:1px solid #ddd;">%s</td></tr>',
            escapeHtml(humanizeFieldName($label)),
            nl2br(escapeHtml($value))
        );
    }

    $rows .= sprintf(
        '<tr><th align="left" style="padding:8px;border:1px solid #ddd;background:#f7f7f7;">IP Address</th><td style="padding:8px;border:1px solid #ddd;">%s</td></tr>',
        escapeHtml(clientIp())
    );

    $rows .= sprintf(
        '<tr><th align="left" style="padding:8px;border:1px solid #ddd;background:#f7f7f7;">User Agent</th><td style="padding:8px;border:1px solid #ddd;">%s</td></tr>',
        escapeHtml(substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300))
    );

    return '<h2>New Absolute Assets Lead</h2><table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;max-width:760px;">' . $rows . '</table>';
}

function buildPlainTextEmail(array $payload): string
{
    $lines = ['New Absolute Assets Lead', ''];

    foreach (filterEmailFields($payload) as $label => $value) {
        $lines[] = humanizeFieldName($label) . ': ' . $value;
    }

    $lines[] = 'IP Address: ' . clientIp();
    $lines[] = 'User Agent: ' . substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300);

    return implode(PHP_EOL, $lines);
}

function filterEmailFields(array $payload): array
{
    $excluded = [
        '_captcha' => true,
        '_honey' => true,
        '_next' => true,
        '_subject' => true,
        '_template' => true,
    ];

    return array_filter($payload, static function ($value, $key) use ($excluded): bool {
        return !isset($excluded[$key]) && trim((string) $value) !== '';
    }, ARRAY_FILTER_USE_BOTH);
}

function enforceRateLimit(array $config): void
{
    $settings = (array) ($config['rate_limit'] ?? []);

    if (($settings['enabled'] ?? true) === false) {
        return;
    }

    $maxAttempts = max(1, (int) ($settings['max_attempts'] ?? 5));
    $windowSeconds = max(60, (int) ($settings['window_seconds'] ?? 900));
    $rateFile = sys_get_temp_dir() . '/absolute-assets-contact-rate.json';
    $ipHash = hash('sha256', clientIp());
    $now = time();
    $records = [];

    $handle = fopen($rateFile, 'c+');
    if ($handle === false) {
        return;
    }

    try {
        flock($handle, LOCK_EX);
        $contents = stream_get_contents($handle);
        $decoded = $contents !== '' ? json_decode($contents, true) : [];
        $records = is_array($decoded) ? $decoded : [];

        foreach ($records as $hash => $entry) {
            if (($entry['reset_at'] ?? 0) <= $now) {
                unset($records[$hash]);
            }
        }

        $entry = $records[$ipHash] ?? [
            'count' => 0,
            'reset_at' => $now + $windowSeconds,
        ];

        if (($entry['count'] ?? 0) >= $maxAttempts) {
            throw new RateLimitException('Rate limit exceeded.');
        }

        $entry['count'] = ((int) ($entry['count'] ?? 0)) + 1;
        $records[$ipHash] = $entry;

        ftruncate($handle, 0);
        rewind($handle);
        $encodedRecords = json_encode($records);
        if ($encodedRecords !== false) {
            fwrite($handle, $encodedRecords);
        }
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function respond(bool $success, string $message, int $statusCode): void
{
    if (wantsJson()) {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'success' => $success,
            'message' => $message,
        ]);
        exit;
    }

    if ($success) {
        header('Location: ' . safeRedirectUrl((string) ($_POST['_next'] ?? '/thank-you/')), true, 303);
        exit;
    }

    http_response_code($statusCode);
    echo escapeHtml($message);
    exit;
}

function wantsJson(): bool
{
    $accept = strtolower((string) ($_SERVER['HTTP_ACCEPT'] ?? ''));
    $requestedWith = strtolower((string) ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? ''));

    return strpos($accept, 'application/json') !== false || $requestedWith === 'xmlhttprequest';
}

function safeRedirectUrl(string $url): string
{
    if ($url === '') {
        return '/thank-you/';
    }

    $parts = parse_url($url);

    if ($parts === false) {
        return '/thank-you/';
    }

    $host = strtolower((string) ($parts['host'] ?? ''));
    if ($host !== '' && $host !== 'absoluteassets.in' && $host !== 'www.absoluteassets.in') {
        return '/thank-you/';
    }

    return $url;
}

function isHoneypotFilled(array $post): bool
{
    return trim((string) ($post['_honey'] ?? '')) !== '';
}

function normalizeMobile(string $mobile): string
{
    $digits = preg_replace('/\D+/', '', $mobile) ?? '';

    if (strlen($digits) === 12 && substr($digits, 0, 2) === '91') {
        return substr($digits, 2);
    }

    return $digits;
}

function sanitizeKey(string $key): string
{
    return preg_replace('/[^a-zA-Z0-9_\-]/', '', $key) ?? '';
}

function sanitizeValue($value): string
{
    if (is_array($value)) {
        $value = implode(', ', array_map('sanitizeValue', $value));
    }

    $value = trim((string) $value);
    $value = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '';

    return substr($value, 0, 1000);
}

function sanitizeSubject(string $subject): string
{
    $subject = preg_replace('/[\r\n]+/', ' ', $subject) ?? '';
    $subject = trim($subject);

    return $subject !== '' ? substr($subject, 0, 180) : 'New website enquiry';
}

function humanizeFieldName(string $name): string
{
    $name = trim($name, '_');
    $name = str_replace(['_', '-'], ' ', $name);

    return ucwords($name);
}

function escapeHtml(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function clientIp(): string
{
    return (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function logContactError(array $config, string $message, array $context = []): void
{
    $entry = json_encode([
        'time' => date(DATE_ATOM),
        'message' => $message,
        'context' => $context,
    ]);

    if ($entry === false) {
        $entry = date(DATE_ATOM) . ' ' . $message;
    }

    $logPath = (string) ($config['log_path'] ?? '');

    if ($logPath !== '') {
        $directory = dirname($logPath);
        if (!is_dir($directory)) {
            @mkdir($directory, 0755, true);
        }

        if (@error_log($entry . PHP_EOL, 3, $logPath)) {
            return;
        }

        error_log($entry);
        return;
    }

    error_log($entry);
}
