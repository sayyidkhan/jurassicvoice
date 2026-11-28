# Operation Reclamation

The campaign ends when the player frees both captives, disables all three military relays, destroys the Lazarus core, and survives the final counterattack. The HUD, objective checklist, and navigation target derive from the same simulation state.

| Stage | Completion condition | Next objective |
| --- | --- | --- |
| Survive | Raid one food business | Collect three DNA vials |
| Evolve | Spend DNA on an evolution | Free the two captives |
| Liberate | Clear guards, break cages, and rescue the triceratops and T. rex | Disable three relays |
| Retaliate | Defeat each relay's guards and attack its power unit | Reach Lazarus headquarters |
| Lazarus | Defeat headquarters guards and destroy the core | Survive the counterattack |
| Reclaim | Stay alive for 90 seconds | Victory and Endless Rampage |

Relays stay protected until both rescues are complete. Headquarters stays protected until all three relays are disabled. Guard protection is removed only when that site's guards are defeated. Disabled structures reward the player once and change to rubble in the scene.

Destroying the core restores health, hunger, and stamina. The counterattack sends three elite waves at 0, 30, and 60 seconds. Normal ambient spawning pauses during this encounter; surviving patrols remain active. Food stores continue to replenish. The player may move throughout the city. Pausing also pauses the countdown, and death takes precedence over a simultaneous timer expiry.

Victory stops combat and simulation time. Continuing into Endless Rampage retains the current city, unlocked species, evolution, and score, and restores the player's vitals. The browser saves the mode unlock for future runs. New runs start their own progression; active runs are not saved between reloads.

## Verification

- `tests/campaign.test.js` checks objective progression, prerequisites, guard protection, one-time rewards, victory, death precedence, and site clearance across five seeds.
- `tests/survival.test.js` completes a seeded campaign through public movement and action rules, including normal food restocks, combat cooldowns, DNA collection, both rescues, all four sites, and the final assault. It does not teleport, remove guards, grant DNA, or enable invulnerability in that full-run test.
- Browser checks cover the first raid updating the checklist and HUD, mobile layout, the final countdown, victory, and the transition to Endless Rampage. Late-game UI checks used a temporary, separate fixture server, with no debug routes or shortcuts added to the shipped game.
- [Objective panel](screenshots/campaign-objectives.png), [mobile checklist](screenshots/campaign-mobile.png), and [victory screen from the QA fixture](screenshots/campaign-victory-qa.png).

The automated completion test establishes that a normal run can win on its tested seed. Human difficulty, voice latency, and completion time still need playtesting.
