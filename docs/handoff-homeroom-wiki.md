# Handoff: connect homeroom.wiki to the live HomeRoom app

For the Claude session on Ameya's computer (and for Ameya). This picks up a task started on Arvindh's machine.

## Goal

Make **https://homeroom.wiki** serve the HomeRoom app, which is already live on DigitalOcean App Platform at
**https://homeroom-inhhy.ondigitalocean.app**. This is for the MLH GoDaddy Registry track (.wiki is a GoDaddy Registry domain).

The Devpost deadline is 8am on Dec 6, 2026, so this needs to be done before then.

## What's already done

- **DigitalOcean:** done. In the `homeroom` app, under Networking → Domains, `homeroom.wiki` is added as the **PRIMARY** domain with "You manage your domain" chosen. Its status is **Pending** because it's waiting for the DNS.
  - Earlier, a DNS zone for homeroom.wiki may also have been created under DigitalOcean's Networking → Domains page. It has no effect, because the nameservers are at Porkbun. Leave it alone.
- **DNS:** not done. The domain is registered at **Porkbun** on Ameya's account.
  - Nameservers: `curitiba`, `fortaleza`, `maceio` and `salvador` `.ns.porkbun.com`.
  - homeroom.wiki still points to Porkbun's parking page (`pixie.porkbun.com`, 207.207.210.229 / .107).

## What to do (Porkbun, in Ameya's Chrome)

1. **Ameya signs in to porkbun.com himself.** Claude never enters passwords, 2FA codes or captchas.
2. Go to Account → Domain Management, find **homeroom.wiki**, and open **DNS** (in the Details dropdown or the "DNS" link).
3. **Delete the parking records.** These are the ALIAS/CNAME/A records on the root (blank host) or `*` that point to `pixie.porkbun.com` or 207.207.210.x. Don't touch MX or TXT records unless they are clearly parking-only.
4. **Add these two records:**

   | Type  | Host          | Answer                               | TTL     |
   |-------|---------------|--------------------------------------|---------|
   | ALIAS | *(leave blank)* | `homeroom-inhhy.ondigitalocean.app` | 600     |
   | CNAME | `www`         | `homeroom-inhhy.ondigitalocean.app`  | 600     |

   If ALIAS isn't accepted, add two **A** records with a blank host instead: `162.159.140.98` and `172.66.0.96`. DigitalOcean showed these for this app.
5. **Turn off URL forwarding** for homeroom.wiki if it's on (it's in the domain's Details section). Forwarding overrides the DNS records.
6. Optional: on DigitalOcean (cloud.digitalocean.com → Apps → homeroom → Networking → Domains → Add domain), add `www.homeroom.wiki` with "You manage your domain". DigitalOcean access may need Arvindh's login.

## How to check it worked

DNS on Arvindh's network was blocked, so these checks use DNS-over-HTTPS:

```bash
curl -s "https://dns.google/resolve?name=homeroom.wiki&type=A"
curl -s "https://dns.google/resolve?name=www.homeroom.wiki&type=CNAME"
```

The first check should no longer return 207.207.210.x. Once DigitalOcean shows the domain as **Active** (usually 5–30 minutes; it also issues the HTTPS certificate), run:

```bash
curl -s https://homeroom.wiki/api/health   # expect {"ok":true,"units":...,"students":...}
```

Then open https://homeroom.wiki in the browser and confirm the HomeRoom landing page loads.

## Notes

- The app's `NEXT_PUBLIC_APP_URL` is `${APP_URL}` in `.do/app.yaml`. That means DigitalOcean's own URL, so join links and QR codes keep using the ondigitalocean.app address. That's fine for the demo, and no change is needed.
- Don't push to `main` during judging. Every push redeploys the app.
- Close any Chrome tabs Claude opens once it's done.
