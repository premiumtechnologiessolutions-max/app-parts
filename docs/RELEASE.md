# Lebanon release checklist

## 1.0.0-rc.1

This candidate brings the driver garage, parts requests, supplier workflows, insurance directory, audited owner tools and private installation into one source tree. The latest changes add local vehicle photos, simplify navigation and quote preparation, and check the shared domain code in strict mode.

### Source acceptance

1. Read the [Lebanon acceptance record](LEBANON-ACCEPTANCE.md) and review changes since the last candidate. Keep real customer and partner records out of test data.
2. Verify a clean install with `npm ci --ignore-scripts` and `npm run verify`. Confirm the database, browser, offline demo and recovery jobs as well as both CodeQL analyses on GitHub.
3. Merge the reviewed commit through a pull request. Record the resulting full commit ID and confirm the checks on `main`. Builds use the Git commit for runtime identification.

### Private installation

Use [the shared-host instructions](SHARED-HOST.md) for an existing host. The static Vercel presentation has Git auto-deploy disabled. The application workflows have no production deployment job.

1. Verify the current version, installation market, mode, free resources, project scope and a restorable backup. Record the previous image and its commit. Follow the [update and rollback procedure](HOSTING.md) within the correct project.
2. Verify readiness, expected commit on `/health/version`, market `LB`, demo disabled and private network bindings. Verify sign-in and owner access on a trusted device, then test an independent driver session. Check that supplier and public views cannot display a driver's private photos.
3. If acceptance fails, stop the rollout. Preserve the logs and backup. Revert the code via a pull request and use the compatible previous image. Check schema compatibility before rollback. Rehearse database restoration in an isolated database first.

### Before commercial launch

- [ ] Confirm a domain, HTTPS, device enrollment, owner recovery, and real-device notification behavior.
- [ ] Verify an [independent backup and restore](OFFSITE-BACKUP.md), resource headroom and incident monitoring.
- [ ] Verify inventory, fulfilment and delivery with a supplier. Verify each published insurance term with its source. A directory listing alone establishes no partnership.
- [ ] Obtain launch approval and record the approved commit before tagging a stable release or changing public traffic.
