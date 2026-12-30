# SSH: log in with keys, not passwords

| File | Goes on | What it does |
| --- | --- | --- |
| [00-hardening.conf](00-hardening.conf) | The server | Turns off password and root logins |
| [client-config.example](client-config.example) | Your computer | Safer defaults when you connect |

## Install it without locking yourself out

You need a normal user on the server that can use `sudo`.

1. On your computer, make a key and copy it to the server:

   ```sh
   ssh-keygen -t ed25519
   ssh-copy-id deploy@203.0.113.10
   ```

2. Check that the key works by itself. This must log you in without asking for
   the account's password:

   ```sh
   ssh -o PasswordAuthentication=no deploy@203.0.113.10
   ```

3. **Keep that window open.** On the server, install the file and test it:

   ```sh
   sudo install -m 0644 00-hardening.conf /etc/ssh/sshd_config.d/
   sudo sshd -t
   sudo sshd -T | grep -Ei '^(passwordauthentication|permitrootlogin)'
   ```

   Both settings must say `no`. If they do not, your main `sshd_config` may not
   load the `sshd_config.d` folder, or it may set the value earlier.

4. Reload SSH: `sudo systemctl reload ssh` (the service is `sshd` on Fedora and
   Red Hat).

5. Log in from a **second** window. If that fails, use the first window to
   delete the file and reload again.

## Good to know

- Port forwarding is off. Tools that work through SSH tunnels, such as some
  editors, need the `AllowTcpForwarding` line removed.
- OpenSSH 10.1 and later warns you when a server lacks post-quantum key
  exchange. The fix is to update the server's OpenSSH.
  See [OpenSSH's explanation](https://www.openssh.org/pq.html).
- A private key is a secret. The file ending in `.pub` is the only one to share.
