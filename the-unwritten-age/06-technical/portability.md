---
id: TEC-PORT
title: Portability and standalone path
status: proposal
version: 0.1
depends_on: [TEC-ARCH, TEC-DEPLOY]
---

# Portability and standalone path

The portability strategy is the adapter design in [`architecture.md`](architecture.md) (sections 1, 6) and ADR-0001; the deployment comparison and licences are in [`deployment-and-licensing.md`](deployment-and-licensing.md).

Summary: the core and the game layer never import Yumina, React or a renderer. Moving to a standalone release replaces only the adapter (saves, AI calls, app shell). Yumina's Apache-licensed engine can provide narration in a standalone build; its AGPL packages cannot ship in a proprietary product.
