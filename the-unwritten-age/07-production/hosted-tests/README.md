# Hosted and iPhone tests — what the director needs to do

**Why this exists.** Everything so far was tested in this development container: in Node, and in a headless Chromium browser using the same security rules as Yumina's card sandbox. That is **not** hosted Yumina and **not** an iPhone. Four questions can only be answered with your Yumina account and your phone. None of them blocks current work; the answers decide how large and how fast the real game may be.

**The file to use:** `the-unwritten-age-p0.card.json` in this folder (about 150 KB). It is prototype P0 with the first P1 additions (hunger and eating, the learning rules, a market stall at the crossroads whose prices follow stock): the edge of Hollin. It passes Yumina's card schema from this repository's source. `p0.png` shows what it should look like.

Total time: about 20 minutes. Write short answers under each test (or just tell the next session what you saw).

## Test 1 — Does the card import and start? (TE-01)

1. On a computer, open Yumina, go to your cards, choose **Import**, and pick the `.card.json` file.
2. Start a new session with the card.
3. **Expected:** a dark screen with a clock ("06:00 · 1 Icebreak 812"), a green map with a round "@" marker, a text log, and buttons (Pause, Sheet, Ember Hand, Lay tinder, Gather reeds, Rest).
4. **Report:** did it import (yes/no, any error text)? Did the map appear? Roughly how many seconds until it appeared?

## Test 2 — Does it play and save? (TE-02)

1. Click a spot on the map. The marker should walk there smoothly while the clock runs.
2. Press **Rest**, wait a few seconds, press **Stop resting**. Note the clock time.
3. Close the browser tab completely. Open the session again.
4. **Expected:** the same clock time (within a few game minutes), the same position, the same log lines.
5. **Report:** was the state kept? Did Yumina show any warning or error while playing (for example about saving too often)?

## Test 3 — Do Yumina's rewind tools keep cost and benefit together? (TE-03)

1. Walk next to the large standing stone east of the village (the **Leaning Stone**) and tap it. Accept **The Sure Hand**. Open **Sheet** and note Fatigue (it should have risen by 30).
2. Type any message in Yumina's chat box so the AI answers once. Then use Yumina's **regenerate** on that answer two or three times.
3. **Expected:** Fatigue and the bargain stay exactly as they were; nothing is granted twice.
4. If Yumina offers **revert**, **branch** or **restore checkpoint** to a point before the bargain, use it.
5. **Expected:** both the bargain and the added fatigue are gone together — never one without the other.
6. **Report:** what happened in steps 3 and 5?

## Test 4 — iPhone (TE-07)

1. Open the same session in Safari on the iPhone (or the Yumina app, if you use it).
2. Tap around the map for a minute. Use Ember Hand next to the fire pit after **Lay tinder**.
3. **Report:** is movement smooth or jerky? Are the buttons large enough to hit? Does anything fall off the screen edge? Did the page ever reload by itself? Does the game continue correctly after you switch to another app and return?

## A warning for testers

New since the first build: your clothes and knife are listed on the **Sheet**, where they can be put on, taken off or put away. The first night is cold in a shirt and hose (the top line shows **Cold**); a cloak from the stall, a fire, a roof, or your cot answers it. The map now runs south to East Lane and Withy End, with about 25 townsfolk who keep their own days; tap one next to you to talk. Each dawn the log tells the day's weather; rain soaks you in the open. Anyone can be asked for **News**. **Compose a working** lets you put together heat, cold or water by touch, thrown, or spread wide; if it would cost more mana than you hold, the screen says exactly what overdrawing would take from you before you choose. The **Journal** button lists what your character knows and how they came to know it. At the forge, **Make or mend** opens Dorn's second anvil once he knows you (work a shift or talk to him first).

In the reeds at the south-east corner of the map a boar sow guards her young. The game warns you once when you come near ("the mud here is torn up…"). If you go on, she charges, and with the starting knife and no armour the fight usually ends in a grave wound. This is intended. To try the fight panel on purpose: walk in, choose **Guard**, then **Back away** until clear, then press **Bind your wounds**.

## If something fails

A failure is useful information, not a problem you need to fix. Copy any error text exactly and note at which step it happened.
