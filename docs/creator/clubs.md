---
title: "Creator clubs"
description: "Open a paid club on Yumina: what you need, tiers and prices, members-only worlds and works, posts, the club chat, the welcome message, badges, income, and the rules for renaming, repricing and closing."
---

# Creator clubs

A club is a monthly subscription to you. Players pick a tier, pay each month, and get what that tier gives: your club's badge, its chat, worlds and works only members can use, your posts, and their name on your page. Each creator has one club.

## Opening a club

Open the **Creator Hub** from your profile and go to its **Club** tab. It shows what a club needs, with your real numbers:

- Account level 4.
- 10 players in one of your public worlds. A player is another account that played it 10 minutes or more. Language versions of the same world count together.

A payout method is not needed to open a club, only to withdraw what it earns. The same page lets you add a PayPal email or set up Stripe. See [Earnings and payouts](./earnings.md).

Press **Apply for a club** to open **Set up your club**:

- **Club name**, up to 40 characters.
- **Badge name**, up to 24 characters. It shows beside your members' names. Leave it empty to use the club name.
- **About the club**, up to 500 characters, and a cover. Players see both on the club's card, its page and the join sheet.
- **Tiers**, cheapest first. See below.

Tick the box confirming your club's worlds are your own work, then press **Submit for review**. Yumina reviews the club exactly as you sent it, and approval opens it that way. While you wait you can change it and press **Submit changes**. If it is not approved, the reason is shown, and you can change it and apply again.

## Tiers

A club has 1 to 5 tiers. For each tier you set:

- A name, up to 24 characters.
- A price a month, from $0.99 to $999.99. Tiers must be at least $0.50 apart.
- A picture, cropped square. Without one, the tier shows painted flowers in its colour.
- **About this tier**, a few lines, up to 300 characters.
- What **Yumina provides**: **The club badge beside your name**, **The club chat**, **Your name on the creator's page**, **A numbered badge**.

Each tier includes everything in the tiers below it. The setup page shows how each tier looks when a player joins and what you receive per subscriber.

Which worlds, works and posts a tier opens is set on each one, by its lowest tier: members on that tier or any pricier tier get it.

### Changing tiers once the club is open

- A price never changes. **New price** opens the same tier at the new price, and the old one stops taking new members and shows as "old price". If the new price is lower, its members move to it at their next renewal and are told. If it is higher, they keep renewing at the old price and are not notified. Once nobody is on the old tier, you can remove it. If nobody is on a tier, its price simply changes.
- Removing a tier nobody is on is instant. With members, it stops taking new members now and goes in 30 days. Members are told, then renew on the next cheaper tier at its price, or their subscription ends with no further charge.
- Adding a perk is instant. Taking a perk off waits 30 days once the club has members, and the members who lose it are told.
- **Close to new subscribers** stops a tier taking new members. Members on it keep it. **Reopen** undoes it.
- A tier's description and picture change any time. The club name, the badge name and each tier's name can each change once every 30 days.
- 5 tiers at most, and an old-price tier that still has members counts.

## The Club tab once you are open

After approval the **Club** tab has **Overview**, **Tiers**, **Club worlds**, **Posts**, **Members & income**, **Club chat** and **Settings**. **See it as a player** previews the club as a visitor or as a member of any tier, on desktop or phone. Nothing is charged in the preview.

Your profile also shows your club at the top: members, income, chat activity, a button to add works, the club chat, and your latest posts.

## Members-only worlds

There are two ways to put a world in the club:

- In the publish window, choose **Subscribers only** under visibility. Pick the lowest tier under **From**, and under **Open to everyone** pick **Members only**, **In 7 days** or **In 30 days**.
- In **Club worlds**, press **Add works to the club** and pick worlds.

Putting a card in your club locks its other language versions too, so you do it once. A club world is listed on Discover with a lock, and its page shows your club and the tier it needs. Only you and members on that tier or above can play it. A world you have not published yet stays hidden until you publish it.

You can put a world in the club that people already play. Before you confirm, Yumina shows how many players would need to join to keep going. Their saves stay. They are told once, and a player hears that a given world locked at most once a month.

On its open date the world becomes free for everyone and is listed like any public world, and your followers and members are told. **Open now** opens it early. A world that opened can go **Back into the club** a day after it opened, at the soonest.

**Take out of the club** depends on the world's past. A world that was public before goes back to everyone, free. A world that was only ever the club's is unpublished, and members can no longer play it. You can publish it again from its publish settings.

## Members-only content

A world everyone can play can still keep some of itself for your club: a route, an opening, a few characters, a mini game, a voice or a picture. While your club is open and has tiers, a lock shows up in these places:

- **Members only** in the publish settings lists everything on the card you can lock, by kind, with a tier picker for each.
- In the Studio, where you edit scenarios, openings, entries and folders, variables, behaviors, voices and assets, and on the canvas blocks: press the lock and pick a tier. Locked parts on the canvas show 🔒 and the tier name.
- A playtest can show the card as everyone, a non-member or one tier's member sees it.

A tier means "this tier and up". Changes apply at once, with no review. Every language version of the same card shares these settings, so you set them once.

| What you lock | A player below the tier |
|---|---|
| Scenario | Gets none of it: its entries, variables, behaviors and the AIs placed in it are all gone, and the story plays as if it weren't there |
| Opening | Doesn't get that opening when a story starts. Until their first message, the top of the chat shows it with a lock; pressing it opens the join window |
| Entry, folder | The AI never reads it. The card shows 🔒 and the tier's name |
| Variable | Gets none of it: the AI doesn't see it and the interface can't read it |
| Behavior | It doesn't run. A behavior written as code isn't sent to them |
| AI | Isn't there. When the interface calls it with `api.callAi`, the answer has `clubOnly: true` instead of an error |
| Voice | Lines are read in the narrator's voice or the default one instead |
| Asset | Every address on the card that points to the file is taken out |
| Illustration model | Illustrations are drawn without it |

When you save, Yumina warns you if every opening is locked, or if a locked scenario is one every opening enters. You can still save.

What players see:

- The world's page says "This card has members-only content", with **Join the club** beside it, which opens the join window on the right tier. A member one tier short sees **Upgrade**. Members see "This card's members-only content is unlocked".
- When a membership ends, the save stays. From the next turn the members-only content is gone, and if the story was in it, the chat says "Members' content is closed" once. Renewing brings the content back, with the locked variables' values.
- A multiplayer story goes by the lowest tier in the room: one player below it keeps that part out for everyone.
- A copy anyone else makes has no members-only content, a member's copy included. Your own copy keeps it.

You, the people who edit the card with you, and Yumina's admins always see everything, and review sees everything too.

The interface code goes to every player whole, so it can't be locked. It can read `api.club` (`member`, `rankName`, `meetsRank(rankId)`) to show members their way in; someone who digs the code out still can't play the members' part, because the server never sends them its scenarios, variables or AIs. Asset files work the same way: non-members never get the address, but anyone a member passes it to can open it. A member's chat log, and anything they share from it, holds the members' story.

## Packs, models, elements and works

Where you share a bundle, a model, an element, or a picture, video or music, you can choose **Everyone** or **Subscribers only**, with the same lowest tier and open date as a world. Once you have shared something of a kind, **Club worlds** gets a filter for it, so you can add or take out items there too.

| Kind | What the lowest tier controls |
|---|---|
| Bundles | Only members at the tier or above can install it. Once it is in a world, everyone plays that world as usual. |
| Models | Only members at the tier or above can generate with it or bind it to a world. A world it is already bound to keeps drawing for every player. |
| Elements | Only members at the tier or above can take it. What they have taken stays theirs. |
| Pictures, videos, music | Only members at the tier or above see the original. Everyone else sees a blurred cover, and it stays out of the Plaza until it opens. A work shared with the club is reviewed first. |
| Prompts | Only members at the tier or above can install it. What they have installed keeps working for them. |
| Recipes | Only members at the tier or above can use it. Everyone else sees what it makes, not its steps. A member who used it keeps it after their membership ends. |

Taking an item out works like a world: one shared only with the club stops being shared, and one that was public before goes back to everyone. What members already took stays theirs.

## Posts

Write posts from the **Posts** tab or from your profile. Press **New post**, then add:

- A title, up to 80 characters, and up to 2,000 characters of text. Pictures alone are also a post.
- Up to 9 pictures, with **Upload from computer** or **Choose from assets**.
- Up to 9 of your club's worlds and items, with **Add from your club**.
- **Who reads it**: the lowest tier that can read the post.

Members who can read it get a notification. Your followers who can't read it are told a post is there, with its title only. On your profile and the club's page, a locked post shows its title, what it shows, and its first picture blurred. Its text is never shown to anyone who can't read it. You can delete a post at any time.

## The club chat

Each club has one chat, in Messages. You and every member whose tier includes the chat are in it. Give it a picture in the **Club chat** tab. Club chats take text only.

In the chat you can **Pin** a message, **Ask a poll** with 2 to 6 answers, **Mute for a day**, and **Remove from the club and refund**. Your first message after a quiet while, and every poll, notifies members who are not in the chat right then. Members can report a message or a person. Reports go to Yumina, not to you.

## Welcome message

In **Settings**, write a **Welcome message**, up to 1,000 characters. Each new member gets it as a direct message from you when they join, and can reply. Leave it empty to send nothing.

## Badges

A tier with the badge puts your club's badge beside the member's name in comments, messages and the community, in the tier's colour or with the tier's picture. A new member who wears no other club's badge starts wearing yours. A player wears one club badge at a time and switches with **Wear**.

The badge has levels 1 to 20, from points the member earns in your club:

- Each day subscribed: 10 points on your cheapest tier, 15 on the second, 25 on the third and above.
- Each hour played in your worlds: 10 points, up to 10 hours a day.
- Each dollar spent on you, subscriptions and tips: 20 points, up to a daily limit that rises with the badge level.

When someone stops subscribing, their badge turns grey and keeps its level. If they join again, it starts over from level 1. **A numbered badge** gives members a number in the order they joined. **Your name on the creator's page** lists them as Patrons on your profile.

## Income

For each charge, card fees and tax come off first. You keep 80% of what is left and Yumina keeps 20%. **Members & income** shows your club income for the last 30 days.

Club income arrives in the **Earnings** tab under **Yume earnings**, as **Subscriptions**. Each charge is held 7 days, then it can be withdrawn like your other earnings. See [Earnings and payouts](./earnings.md).

You can't refund charges yourself. Removing a member refunds the month they are in, if it is paid and still running, and that refund comes off your earnings.

## Members

**Members & income** lists who holds a tier, since when, and their state: **Payment failed** while a renewal is being retried, or an end date after they cancel.

- **Remove** ends their access at once and refunds their current month in full. They can't join again until you press **Let back in**.
- Blocking a member removes them the same way.

## Renewals

Members are charged when they join, then on the same day each month (dates in UTC). When a renewal fails, that member loses your worlds, chat and posts at once while the payment is retried for 30 days. If it is never paid, the membership ends.

## Closing the club

**Close the club** is at the bottom of **Settings**.

- With no members, the club closes at once.
- With members, it closes in 30 days. From now on nobody new can join, and nobody is renewed or charged. Each member keeps the time they paid for until it runs out, at the latest on the closing day. Members are told.
- While the 30 days run, **Keep the club open** takes it back. New members can join and renewals start again. Members whose time already ran out have to join again.

Once the club is closed, its worlds are no longer locked: anyone can play them. You can apply for a new club, and it is reviewed again.

## Related

- [Clubs for players](../guide/clubs.md), what your members see
- [Publishing](./publishing.md)
- [Earnings and payouts](./earnings.md)
