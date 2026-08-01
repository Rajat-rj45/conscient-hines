# cPanel Upload Notes

Upload the contents of this project ZIP into the new cPanel folder:

```text
public_html/Conscient-Hines/
```

Prepared archive name:

```text
conscient-hines-live-20260729-1.zip
```

Required files and folders in that same folder:

```text
index.html
.htaccess
assets/
contact.php
config/smtp.php
config/smtp.example.php
config/.htaccess
PHPMailer/src/
storage/.htaccess
thank-you/index.html
```

The enquiry forms submit to the relative endpoint `contact.php`, so the setup keeps working from the new folder URL as long as `contact.php`, `config/`, and `PHPMailer/` are uploaded beside `index.html`.

This release uses cache-busted frontend assets:

```text
assets/css/style.css?v=20260729-1
assets/js/main.js?v=20260729-1
assets/images/floor-plan-3-5-bhk.png?v=20260729-1
assets/images/floor-plan-4-5-bhk.png?v=20260729-1
```

Upload the root `.htaccess` with `index.html`. It keeps HTML/CSS/JS fresh on cPanel so the live floor-plan layout does not mix old CSS with new HTML.

SMTP credentials are stored only in the local/server-only `config/smtp.php`; this file is intentionally ignored by Git. Use `config/smtp.example.php` as the template when creating or updating the live cPanel config. Credentials are not present in `index.html` or `assets/js/main.js`.

After upload, open the hosted HTTP/HTTPS URL and hard refresh with `Ctrl+F5`. Local `file://` preview cannot submit PHP forms.
