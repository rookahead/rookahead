---
title: Privacy
description: What Rookahead does and doesn't collect: optional accounts, games analysed on your device, cookieless analytics.
updated: 2026-12-31
---

<div class="note">

**In short:** You can use almost all of Rookahead without an account: only friends, messages, public profiles, sharing on the feed, commenting on the daily puzzle, sending feedback, inviting a friend to a game and starting a bootcamp need one. If you make one, we keep your email, your name and your progress so it follows you to other devices, the messages and games you send to friends, any message we send you, plus a simple log of when you use the app. Your profile is public unless you make it private. Games are analysed on your own device. Visits are counted without cookies.

</div>

## Accounts are optional

Reviews, puzzles, the analysis board and playing all work without signing up, and so does joining a bootcamp or a friend's game. Then we keep no personal information about you at all. Friends, messages, public profiles, sharing on the feed, commenting on the daily puzzle, sending feedback, inviting a friend to a game and starting a bootcamp need an account. If you do sign up, your account holds:

- your email address and your username, used only for your account (we never send newsletters or share them);
- if you sign in with Google, the name and profile picture link Google gives us;
- your progress: puzzle rating and streaks, games you played here, your review history and your settings, so they are the same on every device;
- if you connect Lichess while signed in, that connection, encrypted ([more below](#connecting-your-lichess-account));
- a usage log: when you open Rookahead, start or finish a review, solve a puzzle, open Explain, finish a game against the computer or online, or see and use Home’s banners or [Become a contributor](/help), with the kind of device (app, phone or computer). It never holds your moves, your games or anything you type. We use it only to see whether people come back and which parts of Rookahead they use, and to count your days towards a badge, which only you see (if a friend's link brought you here, they see your first 3: [more below](#bring-your-friends)), and to work out your XP, which others see when your profile is public ([more below](#your-profile-is-public-unless-you-make-it-private)); the log itself is never shared or sold, and it is deleted with your account.

If you sign up with email, you also choose a password; it is stored only as a secure hash, never as the password itself. Accounts are stored by Supabase, our database provider (with [daily backups](#delete-your-account)), and account emails (confirming your address, resetting your password) are sent through Resend. Signing in keeps a login token in your browser's storage; it isn't a tracking cookie. You can delete your account, and everything in it, at any time under Settings → Delete account.

## Delete your account

You can delete your Rookahead account yourself, in the Android app or on rookahead.com:

1. Log in.
2. Open **Settings**, then **Account**. On phones, Settings is the gear on the You tab.
3. Next to **Delete account**, press **Delete**, then **Delete forever**.

**Deleted straight away:** your email, username and photo, your profile, your games and reviews, your puzzle progress, your settings, your Lichess connection, your friends, the messages and games you and your friends sent each other, the games you played with friends here, any message from us, what you shared on the feed, your comments on daily puzzles, your likes, and your usage log.

**Kept, but no longer linked to you:** feedback and reports you sent, with any screenshots, so we can still fix what they're about.

**Backups:** once a day we make a locked copy of our database, in case something breaks. Copies are stored privately on GitHub and deleted after 30 days, so what you delete is gone from them within 30 days too. We only open one to test it or to bring back lost data.

## Your profile is public unless you make it private

If you have an account, anyone can open your profile at rookahead.com/@yourname and find you by your username. They see your username, your photo, the month you joined, your puzzle rating and results, the days you played or solved puzzles on Rookahead and your streak, your friends whose own profiles are public, and the games you played on Rookahead against Cassie or the coach, with your accuracy in the ones you reviewed. Any badges you’ve claimed or earned are on it too: founding member with its number, and the ones for helping, such as testing the Android app, finding a bug, explaining moves, sending an idea we used, donating or bringing three friends. If you've connected Lichess, they also see your Lichess username, ratings and games, which their browser asks Lichess for. Your profile never shows your email, or anything from Chess.com.

Public profiles are also listed on rookahead.com/leaderboard, with whether you played today or this week, but never the time (it goes by the same days your profile shows), your level, and the XP you earned this week and this month. XP is points for reviewing games, solving puzzles, playing and coming back. Others see the totals, never what they were for.

Turn on **Private profile** under Settings → Privacy and it stops at once: only your friends can open your profile then, and you’re off the leaderboard. Accounts made before this change are told first, and their profiles become public a week after they've seen the note. Deleting your account deletes your profile too.

Anyone can report a public profile's name or photo. A report holds the username, the reason and an optional note, plus your account if you're signed in; we read them only to keep profiles within the rules.

## The feed

[The feed](/feed) shows what people chose to share, to anyone, with or without an account. Nothing is ever posted for you. When you share a Legendary move or a game, we store the whole game with its review (if it has one), which part of it you chose to show, the title and description you wrote, and the few facts shown under it, such as the opening, your accuracy and what the game did to your rating. When you share a milestone, such as reaching 1700 in blitz or your place in XP this week, we store that number, your words and the facts under it. When you share a card from your 2026 rewind, we store your words and only what that card shows, such as your best win's last moves, not the rest of your year. Your Rookahead name takes the place of the name you played under, and the link to the game on Chess.com or Lichess is left out. A game names your opponent, as the game itself does; a Legendary move shared on its own doesn't.

Only people with a public profile can share, and turning on **Private profile** hides what you've shared from everyone but your friends. You can delete a post at any time, and its likes go with it. Everyone who can see a post can see who liked it: your username and photo, even if your profile is private. Whoever posted it is also told. If you report a post, we store that you did, and don't tell its owner.

## The daily puzzle

The [daily puzzle](/puzzles/daily) is the same for everyone, so its page says how many people solved it. If you solve it with an account, we store that you did and when, and count you. Your username and photo are shown there only if your profile is public; if it's private, only your friends see them.

Once you've finished the puzzle you can read what others said and, with a public profile, comment yourself. A comment is stored with the day it's about and shown to anyone, with or without an account, with your username and photo; turning on **Private profile** hides your comments from everyone but your friends. You can delete a comment at any time, and its likes go with it. Others see how many people liked a comment, never who. If you report a comment, we store that you did, and don't tell whoever wrote it.

## Friends

With an account you can add friends by their Rookahead username; you're friends once they accept, and either of you can remove it at any time. Friends see each other's username, photo, Lichess username (if you've connected Lichess) and when you last opened Rookahead, and can open each other's profile even when it's private. Games you send a friend, with your note, are stored for the two of you and deleted when either of you removes them or deletes their account. A game you play with a friend here is stored while you play, with both usernames (or “Guest”), its moves and its clocks, and is deleted after about a month; anyone with its link can see it until then. Each of you keeps your own copy in My games. Your public profile lists your friends whose own profiles are public. Nobody else can see when you last opened Rookahead or the games you send.

## Bring your friends

Your invite link is rookahead.com/join/yourname, and anyone you give it to sees your username on it. We count how often each link is opened, as a number a day, and keep nothing about who opened it. The browser it's opened in remembers whose link it was for 30 days. If you make an account in that time, we store who invited you, and the two of you become friends straight away, as the page says before you join; you can remove each other like any other friend. Whoever invited you sees your username, your photo, when you joined, and on how many days you've used Rookahead, up to 3, as a friend counts towards their badge after 3. This is deleted when either of you deletes their account.

## Messages

Friends can write to each other. We store each message, when it was sent and when it was read, so the chat is there for both of you on every device. Only the two of you can open it in Rookahead. Messages are encrypted on their way to us, but not end to end: they sit in our database at Supabase, and we don't read them to advertise or share them with anyone. A chat is deleted when either of you deletes their account. If one of you blocks the other, neither can open it while the block is on.

## Feedback and reports

When you send feedback, we keep what you write, the screenshots you add, the page it's about, and your browser and screen size, so we can fix the problem and answer you. A report about a verdict holds the game's moves, the verdict and your note, plus your account if you're signed in. So does an answer you send from [Become a contributor](/help): the move it's about and what you wrote or picked. We keep all of these after you delete your account, but no longer linked to it.

We also keep which jobs you joined on that page, and when, until you delete your account; only you see them there. The page names people who have a badge for helping when their profile is public, as the badge is on their profile already. Anyone else we name only after asking them. Your name leaves the page with your account.

## Bootcamps

A bootcamp is a live board shared by up to 8 people. While it's on, the name each person types, who has the board, and the positions, moves and drawings on it are sent through Supabase to everyone there. We don't save any of it, and the people there don't see your email or account, only the name you type. Anyone with the link can follow while it's on, so share it only with people you want there. Each person's engine runs on their own device, and nobody else sees it. Your browser remembers the name you typed, and keeps the bootcamp in that tab so a refresh brings you back.

## Your games are analysed on your device

The chess engine runs in your browser. Games you load or play are analysed on your computer or phone. Without an account nothing is logged, and your settings, progress and the games you're working on are saved only in your browser's storage, so they survive a refresh; clearing your browser's site data removes them. With an account, the progress listed above is also copied to your account.

## Importing from Chess.com and Lichess

When you load games by Chess.com or Lichess username, your browser fetches that player's public games directly from that site's public API. That site's own privacy policy applies to the request.

## Connecting your Lichess account

If you choose **Connect Lichess**, you sign in on lichess.org itself and Lichess gives your browser a token for your account. We never see your Lichess password. The token is kept in your browser's storage. If you're signed in to Rookahead, it is also kept on your account, encrypted, so your other devices are connected when you sign in there; only your own account can read it back. Without an account it stays in your browser and is never sent to Rookahead's servers. The same goes for a connection you made before 15 December 2026, unless you choose **Use on all devices** under Settings → Linked accounts. Your browser uses the token to ask Lichess's opening explorer about the position on your board (Lichess requires a signed-in account for that), and to play the online games you start in Play: finding an opponent, sending your moves and following the game all happen between your browser and Lichess, as on lichess.org, and those games are Lichess games under its own rules and privacy policy. **Disconnect** under Settings → Linked accounts deletes the token here and from your account, and asks Lichess to cancel it. Deleting your account does the same.

## Lichess cloud evals

When a game is reviewed, your browser asks lichess.org for its stored deep evaluations of the opening positions, one position at a time, until Lichess has none. Only the positions are sent, never your name or the game's players. You can turn this off under Game review → Lichess cloud evals.

## Share links

A share link carries the game and its review inside the link itself, after the "#". Browsers don't send that part to any server, so we never see shared games. Anyone you give a link to can open the game, so share accordingly.

## Hosting and visit counts

Rookahead is hosted by Cloudflare. To count visits we use Cloudflare Web Analytics, which uses no cookies and no personal identifiers. It reports totals such as pages viewed, countries, browsers and which sites people came from. Like any web host, Cloudflare processes technical data such as IP addresses to deliver the site and protect it from abuse.

[Your 2026 rewind](/2026) also keeps four totals a day: how many times it was started, watched to the end, shared and saved as a picture. They are only counts, for everyone together: the rewind never sends us the username you type, your games or what's on your cards, unless you post a card on [the feed](/feed), and then only that card.

## Donations

By UPI, you pay from your own app and we never see your bank details. If you press "Get your receipt", you send us the amount and the payment's transaction ID or a screenshot of it, so we can find it in our account. Only we can see those, and a screenshot is deleted as soon as we've checked it. We keep the amount, the day, the transaction ID and, if you were logged in, that it was you. A guest can add an email for the receipt: it's used for that and nothing else, and [we'll delete it](/feedback) if you ask. Anyone with your receipt's link can see its amount, day and username. If you delete your account, the donation stays in our records without your name.

GitHub Sponsors and Buy Me a Coffee are their own sites, with their own policies.

## Ads

Rookahead shows no ads.

## Embedded boards

Other websites can embed a Rookahead board. The same rules apply there: the game travels in the link, and no cookies are set.

## Changes and contact

If this policy changes, the date at the top will change too. Questions? Open an issue on [GitHub](https://github.com/rookahead/rookahead/issues).
