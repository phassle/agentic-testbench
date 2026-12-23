# testbench.json

Paths start at the project's folder, the one that holds `.testbench/`.

| Field | Meaning |
|---|---|
| `name` | Short name, a-z 0-9 and `-`. Containers and volumes start with `<name>-testbench`, so the developer's normal stack is not touched. |
| `approved` | `true` after the user said yes to PLAN.md. |
| `composeFiles` | The compose files, in order. A later file changes an earlier one. |
| `projectDirectory` | The folder that paths in the compose files start from. Default: the folder of the first file. |
| `profiles` | Compose profiles to turn on. |
| `portOffset` | Added to each published port, for example `10000`. |
| `subnetBase` | The first two numbers of a private network that nobody uses on this computer, for example `10.213`. Only when Docker has no free network left. |
| `jobs` | Services that must stop with exit code 0, such as a migration. The tool finds the ones with `service_completed_successfully` itself. |
| `startSeconds` | How long `up` waits. Default 180. |
| `allowDockerSocket` | `true` lets a service control Docker. It can then get round the seal, so ask the user first. |
| `ready` | List of `{ name, url, status, contains }`. Status is 200 when it is not given. |
| `seed` | List of `{ service, command }`. Runs with `sh` in the running container. |
| `signIn` | One call: `{ url, method, headers, body, status, contains }`. Made-up users only. |
| `checks` | See [One check](#one-check). |
| `random` | The random tests. See [Random tests](#random-tests). `[]` when the product has no pages. |
| `ignore` | Paths that need no check, for example `**/*.md`. |

`**` is any folders, `*` is one part of a name, and a folder name covers everything below it.

## One check

```json
{
  "name": "api",
  "paths": ["api/**"],
  "dir": "api",
  "image": "node:22-alpine",
  "setup": { "command": "npm ci", "inputs": ["package-lock.json"] },
  "keep": ["node_modules"],
  "command": "npx tsc --noEmit && npx vitest run",
  "testCommand": "npx vitest run -t \"$TB_TEST\"",
  "plant": { "file": "api/src/price.ts", "find": "Math.max(0,", "replace": "Math.min(0," }
}
```

- `image`: any image with `sh`. Take the version that CI uses.
- `setup` has internet and runs only when an input changes. Its inputs start at `dir`.
- `keep`: folders in a Docker volume, not on the computer. A path with a leading `/` is a folder in the container, for package caches.
- `command` has no network. Add `"network": "stack"` when the tests need the database: the stack must run, and services have their compose names. Give such tests their own database, so that they do not change the test data.
- `testCommand` gets the name in `$TB_TEST`. The tool looks for "no tests" in the output and then says "could not run". It knows the usual test tools, not all: try a name that does not exist.
- `environment`: settings for the check. `user`: the user that runs it, for example `1000:1000`. Some tests fail as root.
- `only`: `"build"` when the check only builds the code or looks for syntax errors.
- `plant`: `find` must be in the file exactly once. The tool puts the fault in a copy; the real file does not change.

The project's folder is writable in the container. Build output lands there, and on Linux it belongs to root: put such folders in `keep`.

## Random tests

A program, [Bombadil](https://github.com/antithesishq/bombadil), opens a page in a browser in the sealed stack. It clicks, types, scrolls, reloads and goes back at random, and checks your rules after every action.

```json
{
  "name": "shop",
  "url": "http://localhost:8080/",
  "rules": ".testbench/random/shop.ts",
  "seconds": 30,
  "plant": { "file": "web/src/price.ts", "find": "toFixed(2)", "replace": "toFixed(1)" }
}
```

- `url`: the same address as in your browser. It must be a port of the stack. The browser has no internet.
- `rules`: a file in `.testbench/random/`. It can import other files in that folder, and `@antithesishq/bombadil`, which needs no install.
- `phone`: `true` for a small screen. Or `tb random --phone`.
- `plant`: a small fault in product code that breaks one of your rules. `tb prove` builds the product from a copy with that fault, and starts it for a short time. The service must be built from the project's code, or mount it.

```ts
import { always, eventually, now } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

// Clicks, typing, reload, back. And four rules for every site: no uncaught error, no unhandled
// rejection, nothing in the error log, no page that answers 400 or more.
export * from '@antithesishq/bombadil/browser/defaults';

// extract runs in the page after each action, and returns plain data.
const total = extract((state) => state.document.querySelector('#total')?.textContent ?? '');
const busy = extract((state) => state.document.querySelector('.spinner') !== null);

// The name of the export is the name in the report. Write it as a sentence.
export const theTotalIsAPrice = always(() => total.current === '' || /^\d+\.\d\d$/.test(total.current));
export const loadingEnds = always(now(() => busy.current).implies(eventually(() => !busy.current).within(10, 'seconds')));
```

**Good rules** compare two things that the user sees, or a state before and after:

- The sum is the sum of the rows. The number in the menu is the number of rows.
- No page shows `null`, `undefined`, `NaN` or a text key such as `order.title`.
- Loading ends. After an error, the user can go on.
- A person without a right never sees the button for it.

Do not write a rule that is true because nothing is on the page: when the element must be there, say so in a rule of its own.

**Sign-in.** Let a custom action fill in the made-up user. **A button that must not be pressed** (delete the account, sign out): do not export the default clicks. Take `clicks` from `@antithesishq/bombadil/browser/defaults/actions` and filter them. The [manual](https://antithesishq.github.io/bombadil/) shows both.

Each run is different. A pass means that this run found nothing, so run it often. For a long search, use `tb hunt --for 2h`: many short runs from fresh test data, each fault once, in `.testbench/run/hunt/`. A single run of hours is worse: the data grows until the product is slow, and the trace takes gigabytes. When a rule breaks, the output has the page, the last steps and a picture. The whole run is in `.testbench/run/random/<name>/trace.bin`.

## Run it automatically

`.testbench/tb verify` is the one command for CI, and for an agent before it hands over. It starts from empty test data (`--keep-data` keeps it), and stops at the first step that does not pass. In GitHub Actions:

```yaml
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - run: .testbench/tb verify
      - if: failure()
        uses: actions/upload-artifact@v4
        with: { name: random-tests, path: .testbench/run/random }
```

The picture and the trace show what is on the pages. With only made-up data, that is safe to upload.

## Starting points

| Language | `image` | `setup` | `keep` | `command` | `testCommand` |
|---|---|---|---|---|---|
| Node | `node:22-alpine` | `npm ci`, `package-lock.json` | `node_modules` | `npm test` | depends on the tool |
| Python | `python:3.13-slim` | `python -m venv /venv && /venv/bin/pip install -r requirements.txt`, `requirements.txt` | `/venv` | `/venv/bin/pytest -q` | `/venv/bin/pytest -q -k "$TB_TEST"` |
| .NET | `mcr.microsoft.com/dotnet/sdk:10.0` | `dotnet restore`, the project files | `/root/.nuget`, each `bin` and `obj` | `dotnet test --no-restore` | `dotnet test --no-restore --filter "$TB_TEST"` |
| Java | `maven:3-eclipse-temurin-21` | `mvn -q dependency:go-offline`, `pom.xml` | `/root/.m2`, `target` | `mvn -q -o test` | `mvn -q -o test -Dtest="$TB_TEST"` |
| Go (with cgo, such as sqlite: `golang:1.25`) | `golang:1.25-alpine` | `go mod download`, `go.sum` | `/go/pkg`, `/root/.cache` | `go vet ./... && go test ./...` | `go test ./... -run "$TB_TEST"` |
| Rust | `rust:1-slim` | `cargo fetch`, `Cargo.lock` | `/usr/local/cargo/registry`, `target` | `cargo test --offline` | `cargo test --offline "$TB_TEST"` |
| PHP | `composer:2` | `composer install`, `composer.lock` | `vendor` | `vendor/bin/phpunit` | `vendor/bin/phpunit --filter "$TB_TEST"` |
| Ruby | `ruby:3.4-slim` | `bundle install`, `Gemfile.lock` | `/usr/local/bundle` | `bundle exec rspec` | `bundle exec rspec -e "$TB_TEST"` |

These are starting points: take the versions and commands from the project's CI files.

## A compose file for a project that has none

`.testbench/compose.yml`, with `"projectDirectory": "."`:

```yaml
services:
  app:
    build:
      context: .
      dockerfile: .testbench/Dockerfile
    environment:
      DATABASE_URL: postgres://test:test@db:5432/app
    ports: ["8080:8080"]
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_USER: test, POSTGRES_PASSWORD: test, POSTGRES_DB: app }
    volumes: [db:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD", "pg_isready", "-U", "test"], interval: 2s, retries: 30 }
volumes:
  db:
```

`.testbench/Dockerfile` installs the packages, copies the code and starts the product. Everything that needs the internet happens here.

## Limits

- Linux containers only. .NET Framework, WinForms and other Windows-only parts do not run here. For a Windows desktop program, use https://github.com/phassle/clicktest-framework: it needs a Windows machine, and it has no seal.
- UDP ports are not opened on this computer.
- `network_mode: host` or `bridge`, and `privileged`, are refused: they go round the seal.
- Without Node on the computer, the tool runs in a container and controls Docker from there. In a git worktree it cannot read git then: name the files, or use `--all`.
