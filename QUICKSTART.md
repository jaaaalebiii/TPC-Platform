# TPC local demo for Windows

This is the real TPC application with **synthetic demonstration accounts and content**. It runs only on your computer. No Git account, Docker, paid service or production credentials are needed.

1. On GitHub, choose **Code → Download ZIP**. Extract the ZIP to a normal folder, such as Documents. Keep all files together. Paths containing spaces are supported.
2. Install [Node.js 22.17 or newer (22.x), or 24.x](https://nodejs.org/) and [WSL with Ubuntu](https://learn.microsoft.com/windows/wsl/install) if you do not have them. Open Ubuntu once to complete its first-run setup. In Ubuntu, run `sudo apt update && sudo apt install curl tar python3 coreutils`. This is a one-time manual prerequisite; the launcher does not install Windows or Ubuntu system software.
3. Double-click **START-TPC.bat**. On first launch it installs pinned npm dependencies and downloads checksum-verified local backend binaries. Wait until the window says **TPC demo ready**. The website and Mailpit should open automatically.
4. At `http://127.0.0.1:3000/sign-in`, enter one of the displayed demo email addresses. Retrieve its six-digit code from `http://127.0.0.1:55434` (Mailpit). Codes expire; request a new one if needed. These are real local OTP flows, not preset passwords.

The launcher displays four generated `@sitpune.edu.in` identities: **student, President, Secretary and Treasurer**. They are unique to this extracted copy. Their exact addresses are saved in the ignored `.tpc/demo-identities.json` file and shown each time the demo starts. They are synthetic and must never be used for actual college accounts.

Use **STOP-TPC.bat** to stop the demo. Normal stops retain the local database, uploads and accounts. Launching again reuses them without duplicating the synthetic seed. To replace *only this copy's* synthetic demo data, stop TPC and run **RESET-DEMO.bat**; type `RESET-DEMO` at its confirmation prompt, then start again. Keep a backup of the extracted folder if you want to retain a demo before resetting.

## Troubleshooting

- **Port in use:** TPC needs `3000` and `55431`–`55436` on loopback. Close another local TPC stack or program using the reported port and retry. The launcher refuses to attach to an existing developer database or stop it.
- **WSL or Ubuntu missing:** Follow the installation links above, reboot if Windows requests it, and open Ubuntu once. The Ubuntu user should be a normal non-root user on x86-64 Windows.
- **Missing Ubuntu tools:** Run the `apt` command in step 2. If a backend download fails, check internet access and retry; downloaded archives are checksum verified.
- **npm or Node missing / wrong version:** Install a supported Node.js version and reopen the launcher.
- **Startup takes time:** First installation and migration can take several minutes. Keep the START window open. It prints failures instead of opening a partially ready website.
- **No code in Mailpit:** Confirm you used the displayed synthetic email, then request a fresh code. Mailpit shows only local email.
- **Unexpected old page:** Stop TPC, close the browser tab, then start it again. Avoid running a separate `npm run dev` at the same time.

The demo is for local acceptance testing. It is not a production deployment. All services bind to loopback, and credentials plus media are stored under this copy's ignored `.tpc/` directory and its unique WSL database instance. See [docs/M7B.md](docs/M7B.md) for current feature and verification notes.

## Verification status

An extracted fresh copy with a space in its path completed `npm ci` (426 packages, zero reported vulnerabilities). Its launcher detected port 3000 occupied by an existing developer stack and stopped before generating demo credentials or modifying that stack. Stop and empty-reset commands also completed in that copy. A full first-launch seed and browser walkthrough remain unverified while the developer stack occupies the fixed service ports. The source tree passed lint, typecheck and JavaScript syntax checks. Do not interpret the earlier M7B browser tests as validation of this launcher.
