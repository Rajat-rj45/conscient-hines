<?php

// Copy this file to config/smtp.php on the server and fill in real values.

return [
    'host' => 'mail.example.com',
    'port' => 465,
    'encryption' => 'ssl',
    'username' => 'mailer@example.com',
    'password' => 'CHANGE_THIS_SMTP_PASSWORD',

    'from_email' => 'mailer@example.com',
    'from_name' => 'Conscient Hines',
    'to_emails' => [
        'leads@example.com',
    ],
    'smtp_options' => [
        'allow_self_signed_certificate' => false,
    ],

    'log_path' => dirname(__DIR__) . '/storage/logs/contact-errors.log',
    'diagnostic_token' => '',
    'debug_responses' => false,

    'rate_limit' => [
        'enabled' => true,
        'max_attempts' => 30,
        'window_seconds' => 900,
    ],
];

