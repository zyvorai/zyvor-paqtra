# Tutorial: install Paqtra and find your first answer

This walks you from nothing to a working dashboard, then through the first things worth doing. It takes about 15 minutes. You do not need to know Cilium or Hubble internals. Each step says what you should see, and what to do if you do not.

**What Paqtra is, in one line:** it watches the network traffic Cilium already sees in your Kubernetes cluster and shows you what is talking to what, what is being dropped, and why. It only reads. Cilium still decides what is allowed.

## Before you start

You need:

| Thing | How to check |
|-------|--------------|
| A Kubernetes cluster (1.25 or newer) | `kubectl get nodes` lists your nodes |
| `kubectl` pointed at that cluster | `kubectl config current-context` prints the right cluster |
| Cilium with Hubble Relay (Cilium 1.14 or newer) | `kubectl -n kube-system get pods -l k8s-app=hubble-relay` shows a Running pod |

No Cilium yet? Step 2 can install it for you. Do not have a cluster? A local one (kind, k3d, minikube) is fine for trying Paqtra out, as long as it runs Cilium.

You do not need to build anything from source for this tutorial.

## Step 1. Install the `paqtra` command

```bash
curl -fsSL https://raw.githubusercontent.com/zyvorai/paqtra/main/install.sh | sh
# or, on macOS and Linux with Homebrew:
brew install zyvorai/tap/paqtra
```

Check it worked:

```bash
paqtra version --client
```

**You should see** a version number. If you get `command not found`, the install directory (usually `/usr/local/bin`) is not on your `PATH`. Open a new terminal and try again.

## Step 2. Install Paqtra into your cluster

```bash
paqtra install
```

It first checks your cluster (Kubernetes version, Cilium, Hubble, permissions) and stops with a plain message if something is missing. Nothing is changed until those checks pass.

- If Cilium is missing and you want Paqtra to set it up: `paqtra install --with-cilium`. It skips this when a Cilium is already running.
- If the check says Hubble is disabled: `paqtra hubble enable`, then run `paqtra install` again.

## Step 3. Wait until it is healthy

```bash
paqtra status --wait
```

**You should see** every component marked healthy, and the command ends with exit code 0. It can take a minute or two while images are pulled.

If it stays unhealthy, run:

```bash
paqtra doctor
```

`doctor` lists what is wrong (a crash loop, a missing agent, Hubble not reachable) and a fix for each. This is the first command to run whenever something looks off.

## Step 4. Open the dashboard and sign in

```bash
paqtra ui
```

This forwards the dashboard to your machine and opens it in your browser.

**Your browser may warn about the certificate.** Paqtra makes its own certificate, so the browser does not know it. Accept it once; it is kept across restarts, so you will not see the warning on every visit.

**Signing in.** The username is `admin`. There is no fixed default password. It was generated when Paqtra was installed. Read it from the cluster:

```bash
kubectl -n paqtra get secret paqtra-secret -o jsonpath='{.data.ADMIN_PASSWORD}' | base64 -d
```

The sign-in page shows this same command under "Don't have the password?", with a copy button. Copy and paste the password instead of typing it: `I`, `l`, `O` and `0` look alike.

## Step 5. A first look: the Overview

After signing in you land on **Overview**. It answers "is my network healthy right now?" at a glance:

- A **live datapath diagram**: your workloads, Cilium, Hubble and Paqtra, lit up as traffic flows through them.
- Live figures for **flows per second**, **drops per second**, **DNS flows** and an overall **health score**.
- Counts such as Cilium agents and flows indexed.
- **Warnings**, if something needs attention. Each says what it means.

If the figures stay at zero or show a dash, Paqtra has not seen traffic yet. That is normal in the first minute. If they stay empty, the usual cause is that the node agent or Hubble is not feeding flows. Run `paqtra doctor`.

Press **⌘K** (Ctrl+K on Windows and Linux) at any time. It opens a search box that jumps to any page, switches namespace and toggles light or dark mode. You never need to memorize the menu.

## Step 6. Three things to try first

### 6a. See who talks to whom

Open **Investigate, then Service Map**. Each circle is a workload, and each line is traffic that was really observed between two of them. A table of the observed edges, with how much of each was dropped, sits beside the graph.

### 6b. Find out why something is being dropped

Open **Diagnostics, then Drops**. Drops are grouped by the reason Cilium gave, such as "policy denied" or "unsupported protocol", so you start from the cause and not from a pile of log lines. It also shows which workload pair is affected most.

### 6c. Ask "why can't A reach B?"

Open **Investigate, then Path**. Pick a source and a destination. Paqtra walks the path and tells you which policy or condition stopped it, using what Cilium and Hubble actually recorded. This is the fastest way to answer the most common support question.

## Step 7. See what changed

Open **Investigate, then History**. It stores flows over time, so you can look at yesterday and not just right now. Its tabs answer common questions:

| Tab | Question it answers |
|-----|---------------------|
| Top talkers | Who sends the most traffic? |
| Drops by cause | What is being dropped, and why? |
| Drop spikes | When did drops jump, and on which edge? |
| Changes | What is different compared with an earlier time window? |
| Policy audit | If I turn on default deny, which traffic would be dropped? (needs Cilium policy audit mode on) |
| Fan-out | Is one workload contacting an unusual number of targets? |

The same views are on the command line, which is handy for scripts:

```bash
paqtra flows top --limit 5
paqtra flows drops --namespace prod
paqtra flows spikes
```

## Step 8. Prove that policy enforcement works (optional)

```bash
paqtra connectivity test
```

It creates a throwaway namespace, applies a test policy, checks that one client is allowed and another is blocked, and then deletes everything it created. Use it after an install or an upgrade to confirm Cilium is enforcing policy end to end.

## Common problems

| What you see | What to do |
|--------------|------------|
| `command not found: paqtra` | Open a new terminal; check that the install directory is on your `PATH`. |
| `paqtra install` stops on a check | Read the message. It names the missing piece (Cilium, Hubble, permissions). |
| `paqtra status --wait` never turns healthy | Run `paqtra doctor`. |
| Browser shows a certificate warning | Expected the first time. Accept it once. |
| "Wrong username or password" | Use `admin` and the generated password from Step 4, pasted, not typed. |
| Dashboard is empty | Wait a minute, then run `paqtra doctor`. Flows need Hubble and the node agent. |
| You need help from someone else | `paqtra sysdump` makes a redacted support bundle to attach to a ticket. |

## Where to go next

- [The `paqtra` CLI](cli.md): every command, flags and exit codes.
- [Install, build, deploy and test](install.md): Helm, Docker Compose and remote K3s installs.
- [Flow insights](flow-insights.md): the History tabs in depth.
- [Features](features.md): everything Paqtra can do.
- [Architecture](architecture.md): how Paqtra sits around Cilium, and what it never does.
