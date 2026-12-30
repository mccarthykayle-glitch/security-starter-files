# TLS: HTTPS for a website

| File | What it does |
| --- | --- |
| [nginx-https.conf](nginx-https.conf) | Serves one site over HTTPS with TLS 1.2 and 1.3 |
| [check-tls.sh](check-tls.sh) | Tests a live server's certificate and TLS versions |

## Install it

1. Point your domain at the server, then get a free certificate, for example
   from [Let's Encrypt](https://letsencrypt.org/getting-started/).
2. Copy `nginx-https.conf` into `/etc/nginx/conf.d/`. Replace `example.com`
   everywhere, including the folder and certificate paths.
3. Test, then reload: `sudo nginx -t && sudo systemctl reload nginx`
4. From your own computer, run `./check-tls.sh your-domain.com`

Only run the check against servers that you own or have permission to test.

## Good to know

- **Renew automatically.** Let's Encrypt moves from 90-day to
  [64-day certificates](https://letsencrypt.org/2026/10/07/64-day-certs.html)
  on 10 February 2027, so a fixed "every 80 days" reminder will fail.
- The file does not choose key exchange groups. nginx then uses OpenSSL's
  defaults, which include post-quantum key exchange from OpenSSL 3.5.
- It adds no Content-Security-Policy header, because the right one depends on
  what your pages load.
