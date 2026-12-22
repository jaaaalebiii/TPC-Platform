#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(uname -sm) == "Linux x86_64" && $(id -u) != 0 ]]
read -r instance owner authpw restpw signing stack_mode
[[ $instance =~ ^[a-f0-9]{16}$ ]]
[[ $stack_mode == test || $stack_mode == local ]]
root="$HOME/.local/share/tpc-m2"
mkdir -p "$root"; cd "$root"
install_archive(){
 local name digest
 name=$(basename "$1"); digest=$2
 if [[ ! -e "$name" ]]; then curl --retry 3 -fsSL "$1" -o "$name.part"; mv "$name.part" "$name"; fi
 echo "$digest  $name" | sha256sum --check --status
 tar xf "$name"
}
install_archive https://github.com/supabase/auth/releases/download/v2.199.0/auth-v2.199.0-amd64.tar.xz 056ed85d91c2077746fbf639e19ffdd557460c561139dada217f9560606d6852
install_archive https://github.com/PostgREST/postgrest/releases/download/v16.8/postgrest-v16.8-linux-static-x86-64.tar.xz b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac
install_archive https://github.com/axllent/mailpit/releases/download/v1.35.1/mailpit-linux-amd64.tar.gz f4c0d62fcb32faa9747037990dc7667a255224055c9ed482511448fd85e94e20
install_archive https://registry.npmjs.org/@embedded-postgres/linux-x64/-/linux-x64-17.12.0-beta.19.tgz f9d4f8a45653a6cbebc1f988fcb0f07861723ce76908121bb5ad619ec7269ec9
cd package
python3 - <<'PY'
import json,pathlib
for pair in json.load(open('native/pg-symlinks.json')):
 target=pathlib.Path(pair['target'])
 if not target.is_symlink(): target.symlink_to(pathlib.Path(pair['source']).absolute())
PY
cd ..
export PATH="$root/package/native/bin:$PATH"
mkdir -p "$instance"; cd "$instance"; chmod 700 .
if [[ ! -f db/PG_VERSION ]]; then
 initdb -D db -U postgres -E UTF8 --locale=C --auth=scram-sha-256 --pwfile=<(echo "$owner") >/dev/null
fi
pg_ctl -D db -o "-h 127.0.0.1 -p 55432 -k $PWD" -l postgres.log -w start
pids=()
cleanup(){
 for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
 pg_ctl -D db -m fast -w stop
}
trap cleanup EXIT
echo DATABASE_READY
read -r step; [[ $step == auth ]]
mkdir -p templates
echo '<p>Your TPC verification code is <strong>{{ .Token }}</strong>. It expires in 5 minutes.</p>' > templates/code
python3 -m http.server 55436 --bind 127.0.0.1 --directory templates >template.log 2>&1 & pids+=($!)
"$root/mailpit" --listen 127.0.0.1:55434 --smtp 127.0.0.1:55435 --max 100 >mail.log 2>&1 & pids+=($!)
export GOTRUE_DB_DRIVER=postgres GOTRUE_DB_NAMESPACE=auth GOTRUE_DB_MIGRATIONS_PATH="$root/migrations"
export GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:$authpw@127.0.0.1:55432/postgres?sslmode=disable"
export API_EXTERNAL_URL=http://127.0.0.1:55431 GOTRUE_SITE_URL=http://127.0.0.1:3000 GOTRUE_API_HOST=127.0.0.1 GOTRUE_API_PORT=55431
export GOTRUE_JWT_SECRET="$signing" GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_EXP=3600
export GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=false GOTRUE_MAILER_OTP_LENGTH=6 GOTRUE_MAILER_OTP_EXP=300
export GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://127.0.0.1:55436/code GOTRUE_MAILER_TEMPLATES_MAGIC_LINK=http://127.0.0.1:55436/code
export GOTRUE_SMTP_ADMIN_EMAIL=tpc@example.invalid GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=55435 GOTRUE_SMTP_MAX_FREQUENCY=10s
if [[ $stack_mode == test ]]; then
 export GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_RATE_LIMIT_OTP=1000 GOTRUE_RATE_LIMIT_VERIFY=1000
else
 export GOTRUE_RATE_LIMIT_EMAIL_SENT=100 GOTRUE_RATE_LIMIT_OTP=100 GOTRUE_RATE_LIMIT_VERIFY=60
fi
"$root/auth" migrate >migration.log 2>&1 || { echo "Auth migration failed" >&2;exit 1; }
echo AUTH_READY
read -r step; [[ $step == rest ]]
"$root/auth" serve >auth.log 2>&1 & pids+=($!)
PGRST_DB_PRE_REQUEST=internal.private_response PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=55433 PGRST_DB_ANON_ROLE=anon PGRST_DB_SCHEMAS=public PGRST_JWT_SECRET="$signing" PGRST_DB_URI="postgres://authenticator:$restpw@127.0.0.1:55432/postgres?sslmode=disable" "$root/postgrest" >rest.log 2>&1 & pids+=($!)
read -r step || true
