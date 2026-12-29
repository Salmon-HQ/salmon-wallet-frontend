# Changelog

All notable, user-visible changes to the wallet apps are recorded here, newest first. Extension and mobile releases follow store submissions; the web wallet was retired on 2026-09-02. Each entry should list what a user or dApp developer can observe: new/changed flows, fixed bugs, behavior changes.

## mobile 1.5.0 — unreleased

- Balances can be shown in 45 currencies, up from 15, including the Czech koruna, Polish złoty, Swedish krona and Argentine peso.
- Each currency's symbol sits where its own country writes it: 1,234.50 Kč, CHF 1,234.50, €1,234.50.
- Fixed: in any currency other than the US dollar, a token's market cap, volume and all-time high, and the Bitcoin price on Home, were converted twice.
- If the chosen currency has no exchange rate available, amounts are shown in US dollars rather than under the wrong symbol.
- Creating a wallet no longer stops for a recovery-phrase test: after the phrase, "I saved it" goes on to the password. Copying the phrase shows a countdown to when Salmon clears the clipboard and cannot be repeated until it ends.
- Before a new wallet's first transaction, Salmon asks you to confirm its recovery phrase: after your password or biometrics it shows the phrase, then asks for three of its words, each picked from four. A wrong pick shows the phrase again. Wallets you imported or created before this version are never asked.
- Home reminds a new wallet to save its phrase until you confirm it; Settings → Seed Phrase offers the check at any time.
- Pay merchants with Solana Pay transaction requests (`solana:https://…`): scan or paste the link in Send, check the merchant's name and website, review what you send and receive, and confirm.
- When a merchant or a sponsor such as Kora pays the network fee, the review says who pays it. Otherwise you pay it, and Confirm stays disabled without enough SOL or when the network would reject the payment.
- Salmon refuses to sign a merchant transaction with an invalid signature, a missing signature from another party, or no place for your account, and says why.
- If the payment expires before you confirm, Salmon asks the merchant for a new one and shows it again if anything changed.
- Watch-only accounts cannot pay a payment link.
- Fixed: amounts and fees on payment and dApp reviews used a period as the decimal separator in Spanish.
- When prices cannot be loaded, the total shows a dash with "Prices unavailable right now" under it, on Home and on the wallets screen, instead of a total of zero.
- Fixed: a contact saved in the address book appears in the list at once, and an address book screen opened earlier no longer overwrites it.
- Home can fold the Solana token list: Settings sets how many tokens to show and a minimum value, and the rest sit behind "Show more". SOL always stays visible.
- Setting up a wallet from a recovery phrase asks "Solana + Bitcoin" or "Solana only". Settings can turn Bitcoin on or off later; turning it off hides Bitcoin and leaves its funds in the wallet.
- A wallet save that fails or is interrupted leaves your wallets as they were, a retry stores the wallet once, and adding a wallet the device already holds is refused.
- If Salmon cannot read the saved wallets it says so and offers Reset, instead of a generic error.
- A dApp request with several transactions lists each one with what it does or is able to move, and shows the fee of all of them.
- The total says what it leaves out: when exchange rates could not be loaded, and when a staked amount has no price. It waits for the staking amounts instead of jumping, and a failed refresh keeps the exchange rates already held.
- Powerups: Home says when it could not check them and offers a retry, keeps the last answer when a request fails, and gives a region that could not be checked its own notice. A Powerup that could not be saved says so.
- SKR staking says when rewards, the price or a refresh could not be loaded, and uses one price for the header and the staked amounts. Fixed: the per-day estimate was taken from the yearly rate without compounding.
- Payments: a payment above the requested amount settles the request, a late payment is marked as late, and a request that expires while the list is open reads as expired.
- Solana Pay: the merchant row leads with the site's domain and words the name as the merchant's own claim, your address goes to the merchant only after Continue, and each step of preparing a payment gives up after 20 seconds.
- The NFT grid says how many NFTs are hidden as spam and shows them on request.
- Transaction previews show a ticker only for verified tokens.
- Bitcoin: Max leaves the fee out of the amount it fills, change too small for the network to relay goes to the fee, a relay that is rate-limited or times out falls back to a second one, and a send whose outcome the network cannot confirm is shown as unknown rather than failed.
- Pressing Confirm twice on a send sends once.
- The recovery-phrase check closes when the wallet locks.
- A recipient typed as `alice.SOL` resolves like `alice.sol`.
- Fixed: a history page whose transactions were all filtered as spam showed as an empty history.
- Fixed: test networks showed a mainnet price on the token detail.
- Sharing a transaction links to the explorer of its own chain.
- The required-update screen ignores a minimum version more than one major version ahead of the installed app.

## extension 0.19.0 — 2026-12-29

- Balances can be shown in 45 currencies, up from 15, including the Czech koruna, Polish złoty, Swedish krona and Argentine peso.
- Each currency's symbol sits where its own country writes it: 1,234.50 Kč, CHF 1,234.50, €1,234.50.
- Fixed: in any currency other than the US dollar, a token's market cap, volume and all-time high, and the Bitcoin price on Home, were converted twice.
- If the chosen currency has no exchange rate available, amounts are shown in US dollars rather than under the wrong symbol.
- Creating a wallet no longer stops for a recovery-phrase test: after the phrase, "I saved it" goes on to the password. Copying the phrase shows a countdown to when Salmon clears the clipboard and cannot be repeated until it ends.
- Before a new wallet's first transaction, Salmon asks you to confirm its recovery phrase: after your password or biometrics it shows the phrase, then asks for three of its words, each picked from four. A wrong pick shows the phrase again. Wallets you imported or created before this version are never asked.
- Home reminds a new wallet to save its phrase until you confirm it; Settings → Seed Phrase offers the check at any time.
- Pay merchants with Solana Pay transaction requests (`solana:https://…`): paste the link in Send, check the merchant's name and website, review what you send and receive, and confirm.
- When a merchant or a sponsor such as Kora pays the network fee, the review says who pays it. Otherwise you pay it, and Confirm stays disabled without enough SOL or when the network would reject the payment.
- Salmon refuses to sign a merchant transaction with an invalid signature, a missing signature from another party, or no place for your account, and says why.
- If the payment expires before you confirm, Salmon asks the merchant for a new one and shows it again if anything changed.
- Watch-only accounts cannot pay a payment link.
- Fixed: amounts and fees on payment and dApp reviews used a period as the decimal separator in Spanish.
- When prices cannot be loaded, the total shows a dash with "Prices unavailable right now" under it, on Home and on the wallets screen, instead of a total of zero.
- Fixed: a contact saved in the address book appears in the list at once, and an address book screen opened earlier no longer overwrites it.
- Home can fold the Solana token list: Settings sets how many tokens to show and a minimum value, and the rest sit behind "Show more". SOL always stays visible.
- Setting up a wallet from a recovery phrase asks "Solana + Bitcoin" or "Solana only". Settings can turn Bitcoin on or off later; turning it off hides Bitcoin and leaves its funds in the wallet.
- A wallet save that fails or is interrupted leaves your wallets as they were, a retry stores the wallet once, and adding a wallet the device already holds is refused.
- If Salmon cannot read the saved wallets it says so and offers Reset, instead of a generic error.
- A dApp request with several transactions lists each one with what it does or is able to move, and shows the fee of all of them.
- The total says what it leaves out: when exchange rates could not be loaded, and when a staked amount has no price. It waits for the staking amounts instead of jumping, and a failed refresh keeps the exchange rates already held.
- Powerups: Home says when it could not check them and offers a retry, keeps the last answer when a request fails, and gives a region that could not be checked its own notice. A Powerup that could not be saved says so.
- SKR staking says when rewards, the price or a refresh could not be loaded, and uses one price for the header and the staked amounts. Fixed: the per-day estimate was taken from the yearly rate without compounding.
- Payments: a payment above the requested amount settles the request, a late payment is marked as late, and a request that expires while the list is open reads as expired.
- Solana Pay: the merchant row leads with the site's domain and words the name as the merchant's own claim, your address goes to the merchant only after Continue, and each step of preparing a payment gives up after 20 seconds.
- The NFT grid says how many NFTs are hidden as spam and shows them on request.
- Transaction previews show a ticker only for verified tokens.
- Bitcoin: Max leaves the fee out of the amount it fills, change too small for the network to relay goes to the fee, a relay that is rate-limited or times out falls back to a second one, and a send whose outcome the network cannot confirm is shown as unknown rather than failed.
- Pressing Confirm twice on a send sends once.
- The recovery-phrase check closes when the wallet locks.
- A recipient typed as `alice.SOL` resolves like `alice.sol`.
- Fixed: a history page whose transactions were all filtered as spam showed as an empty history.
- Fixed: test networks showed a mainnet price on the token detail.
- The connect window warns when the site has no secure connection.
- The sign-in window says that approving also connects the site, and an approved sign-in leaves it connected.
- The extension can pay only merchants whose site accepts requests from other websites (CORS); mobile has no such limit.

## extension 0.18.0 — 2026-10-28

- Sending a token whose shown balance carries a multiplier (Token-2022 Scaled UI Amount or Interest Bearing, such as tokenised shares) moves the amount on screen, converted at the multiplier in force at that moment, and Max sends the whole balance when the amount on screen is all of it. Within five minutes of a scheduled multiplier change the send stops, so the amount converted is the one the user saw. Max on any token now fills the balance to its last unit. Every Solana send moves the amount exactly as typed, and Review stays closed on an amount with more decimal places than the token has, which a send used to round to a different amount.
- A wallet that came over from the old version without a password, which some earlier releases stored unencrypted, now opens on the password screen: it lists the addresses the wallet's recovery phrases produce so you can check they are yours, and encrypts the wallet under the password you choose there. Nothing else opens, and the wallet does not lock, until it has a password.
- A dApp transaction Salmon cannot fully preview needs Hold to Approve and says why. One that runs a program other than System, Compute Budget, SPL Token, Token-2022, Associated Token or Memo (v1, v3) — directly, through another program, through a token's transfer hook, or where the simulation's log was cut short — shows what its simulation says you give and get as one neutral line under "Simulation: the real result may differ", then the fee and the reason, since that program can make its simulation say anything; a swap through a router reads this way. One that changes an account the balance preview does not show — another account beyond a deposit (including an authority you hold over it), a close authority or rent leaving one of your token accounts, a token account opened for you that someone else can close, tokens you mint into someone else's account, your own account created for another program or given data — keeps its ordinary balance rows and says that an account changed. Payments, token transfers, fees paid by another signer, burns, closing empty token accounts and unwrapping SOL keep their ordinary preview.
- A dApp transaction whose signature never expires (a durable nonce) says so and needs Hold to Approve.
- When the preview cannot run (a network error), the screen says it could not determine what the transaction does and needs Hold to Approve, instead of staying on "Simulating this transaction…". A request that carries no transaction message is shown as one that could not be decoded, and cannot be approved.
- Signing requests from a site approved for another account than the active one are refused until the site connects again, and so is any signing request while the active network is not Solana. The approval window also refuses when the active account changed after the request arrived. The sign-message and transaction screens name the account that signs.
- Approval screens show a site's port and scheme when they are not the default, so `http://example.com` or `localhost:3000` no longer read as `example.com` or `localhost`.
- After you reject or close a site's approval window, requests from that site, and from the tab it asked from, are refused for 30 seconds, so other sites can still reach you. A failed signature does not start this wait. It is best effort: a page that opens a new tab on another subdomain, or a restart of the extension's background worker, starts afresh.
- Approve in a dApp request window also waits, after the window comes to the front, for the pointer to move over the window and then come onto Approve, or for focus to move to one of its controls with the keyboard or a screen reader. A key press on Approve counts only after Approve has held the focus for three quarters of a second, and a waiting Approve tells screen readers how to turn it on.
- Swap checks, before you sign, that the swap pays you: a Jupiter route must send the output to your own account with the amounts on screen, and a 0x route is simulated and refused unless you receive at least the minimum shown. Reported by iblitzc0de.
- Unlocking no longer copies the key that opens the wallet into the extension's storage. Reported by iblitzc0de.
- When the network cannot tell whether a transaction went through, Salmon no longer offers to try again: it keeps following that transaction until the network answers, so a slow network cannot lead to sending twice.
- Transactions Salmon's backend prepares (sending or burning a collectible, Swap) are checked against what the screen shows before you sign, and Solana network addresses are limited to Salmon's provider and Solana's public nodes. Jupiter swaps that take a shared-accounts route, which the wallet refused, go through.
- Swap also refuses a route that would let someone else close one of your token accounts.
- A recovery phrase or private key you copy leaves the clipboard after 60 seconds while Salmon is open, or when you come back to it, as long as the clipboard still holds it.
- The amount field takes no more decimal places than the token has.
- The password screen for a wallet that came over without a password also offers to remove that wallet from this device, after a confirmation. Removing all wallets also removes a wallet left over from the old version, which could come back afterwards.
- The warning for an address no one controls reads "No person controls this address. Anything you send to it may be lost forever." Send review shows the address once, and adds an Address row only when "To" shows a contact's name.
- A Powerup switched off in your region names itself in the notice ("Swap isn't available in this region.").
- A watch-only wallet shows only its assets and NFTs: Home offers no Powerup tabs and no + to add one. Powerups installed on the device come back on a wallet that can sign.
- Sheets and confirmation dialogs share one layout: the details sit in cards with the same spacing in every sheet, and a dialog that only offered a Close button closes from its backdrop.
- Optional analytics asks for your consent again, because it now counts more: how often the app opens, which Powerups you turn on and use, and the dApp connections and signatures you approve (never which dApp), together with the platform and the app version. Events carry no amounts, and the ones that follow a transaction carry only its day. A consent given to the earlier analytics keeps covering only the earlier list.

## mobile 1.4.0 — unreleased

- Sending a token whose shown balance carries a multiplier (Token-2022 Scaled UI Amount or Interest Bearing, such as tokenised shares) moves the amount on screen, converted at the multiplier in force at that moment, and Max sends the whole balance when the amount on screen is all of it. Within five minutes of a scheduled multiplier change the send stops, so the amount converted is the one the user saw. Max on any token now fills the balance to its last unit. Every Solana send moves the amount exactly as typed, and Review stays closed on an amount with more decimal places than the token has, which a send used to round to a different amount.
- A wallet that came over from the old version without a password, which some earlier releases stored unencrypted, now opens on the password screen: it lists the addresses the wallet's recovery phrases produce so you can check they are yours, and encrypts the wallet under the password you choose there. Nothing else opens, and the wallet does not lock, until it has a password.
- A dApp transaction Salmon cannot fully preview needs Hold to Approve and says why. One that runs a program other than System, Compute Budget, SPL Token, Token-2022, Associated Token or Memo (v1, v3) — directly, through another program, through a token's transfer hook, or where the simulation's log was cut short — shows what its simulation says you give and get as one neutral line under "Simulation: the real result may differ", then the fee and the reason, since that program can make its simulation say anything; a swap through a router reads this way. One that changes an account the balance preview does not show — another account beyond a deposit (including an authority you hold over it), a close authority or rent leaving one of your token accounts, a token account opened for you that someone else can close, tokens you mint into someone else's account, your own account created for another program or given data — keeps its ordinary balance rows and says that an account changed. Payments, token transfers, fees paid by another signer, burns, closing empty token accounts and unwrapping SOL keep their ordinary preview.
- A dApp transaction whose signature never expires (a durable nonce) says so and needs Hold to Approve.
- When the preview cannot run (a network error), the screen says it could not determine what the transaction does and needs Hold to Approve, instead of staying on "Simulating this transaction…". A request that carries no transaction message is shown as one that could not be decoded, and cannot be approved.
- The dApp transaction and message screens name the account that signs, and an undetermined preview says why, as the extension does.
- The Back and Confirm buttons on the Swap review and on dApp transaction approvals are the same size as every other button in the app; they were shorter there.
- Swap checks, before you sign, that the swap pays you: a Jupiter route must send the output to your own account with the amounts on screen, and a 0x route is simulated and refused unless you receive at least the minimum shown. Reported by iblitzc0de.
- A dApp on the other Solana network no longer dead-ends: when it asks to connect on Devnet (or Mainnet) and your wallet holds that network, Salmon offers to switch, then shows the usual connect approval. A network Salmon does not support is named in the refusal.
- A dApp that reaches Salmon before any wallet exists is told so, with a button that opens Salmon to create or import one.
- Returning to a dApp to sign takes one fingerprint: the app's own lock no longer competes with the dApp's for the biometric prompt, which showed "Biometric unlock failed" until tapped again.
- The unlock button reads "Use Biometrics" on every device, instead of naming a sensor the phone may not have.
- When the network cannot tell whether a transaction went through, Salmon no longer offers to try again: it keeps following that transaction until the network answers, so a slow network cannot lead to sending twice.
- Transactions Salmon's backend prepares (sending or burning a collectible, Swap) are checked against what the screen shows before you sign, and Solana network addresses are limited to Salmon's provider and Solana's public nodes. Jupiter swaps that take a shared-accounts route, which the wallet refused, go through.
- Swap also refuses a route that would let someone else close one of your token accounts.
- A recovery phrase or private key you copy leaves the clipboard after 60 seconds while Salmon is open, or when you come back to it, as long as the clipboard still holds it.
- The amount field takes no more decimal places than the token has.
- The password screen for a wallet that came over without a password also offers to remove that wallet from this device, after a confirmation. Removing all wallets also removes a wallet left over from the old version, which could come back afterwards.
- The warning for an address no one controls reads "No person controls this address. Anything you send to it may be lost forever." Send review shows the address once, and adds an Address row only when "To" shows a contact's name.
- Powerup availability is checked again each time Salmon returns to the foreground, so travelling into a region where Swap is unavailable hides it, and the notice names the Powerup. When that check fails, the last answer stays.
- A dApp whose identity Salmon cannot verify is shown as "Unverified app claiming to be" its site, and each of its requests needs Hold to Approve. Nothing can be approved while the check runs. Hold to Approve also completes from screen reader actions.
- The warning for an address no one controls appears however the recipient was entered: typed, pasted, scanned, or a .sol domain.
- The iOS app switcher shows no wallet content.
- Sheets share one layout: the details sit in cards with the same spacing in every sheet, a sheet that only offered a Close button closes from its handle, backdrop or Back, and the confirmations that used the system alert use Salmon's own sheet.
- Bottom buttons on send, collectible, confirmation, dApp approval and receipt screens sit as far from the bottom edge as the Powerups button.
- Optional analytics asks for your consent again, because it now counts more: how often the app opens, which Powerups you turn on and use, and the dApp connections and signatures you approve (never which dApp), together with the platform and the app version. Events carry no amounts, and the ones that follow a transaction carry only its day. A consent given to the earlier analytics keeps covering only the earlier list.
- A watch-only wallet shows only its assets and NFTs: Home offers no Powerup tabs and no + to add one. Powerups installed on the device come back on a wallet that can sign.

## mobile 1.2.0 — 2026-09-28

Ships as a binary, 1.2.0, never as an update: the native surface moved on this branch (the Powerups build flag in `metro.config.js`, `eas.json`), and the fingerprint gate holds an OTA back for that.

- Built on Expo SDK 57 and React Native 0.86. iOS now needs 16.4 or later (from 15.1); Android is unchanged (7.0, API 24).
- A build the team no longer supports does not open: at launch the app reads the minimum version published for its store and, when it is older, shows an update screen whose only action opens the store. Nothing about the check can lock a user out by accident — no network, a slow server or an unreadable file all open the app.

- Payments keeps only what is still waiting to be paid on its tab; every request, paid and expired included, is one tap away behind the clock, in a sheet from below. The + and the code icon stay.
- Sheets take turns instead of stacking: opening a second one (the explorer picker over a transaction, a Powerup's detail over the catalogue, a request over the ask form), the first slides down, the second rises, on one darker backdrop; closing runs the inverse, and a tap on the backdrop closes both. A sheet leaves by its own height, the way a native sheet does, so short and tall ones read alike.
- Home's tabs no longer move on launch: installed Powerups and the saved order arrive from storage without animating into place, and the underline lands instead of travelling.
- The Powerups button is the tab bar's search button: 48pt at the trailing edge, the salmon leaps on a tap and stays the salmon while the catalogue is open.
- Activity rows say what an interaction was — swapped, an NFT bought or sold, accounts closed for their rent are hidden — and the detail names the app.
- The wait screen stands for one pulse of the wave, not two.
- Payments, the first Powerup: ask for an exact amount of USDC from a Home tab. The wallet builds a Solana Pay request on the device, shows it as a QR in a sheet, and tells you it was paid only once the transfer is final on the network with the exact amount in your own account. Requests stay on the device; nothing is sent to Salmon.
- Send pays a scanned payment request: recipient, token and amount arrive locked, with who asked and what for, and the transfer carries the request's reference and memo so any Solana Pay receiver recognises it. A request for a token you do not hold is refused, never substituted.
- Face ID unlock works again, and it is the same unlock the password takes. The keychain used to hold a session key tied to the vault, which a password change or a key-derivation upgrade silently orphaned — the switch still read "on" with nothing behind it. It now holds a random key with the password sealed under it, so nothing the wallet does to itself can break the enrolment.
- A Face ID prompt you dismiss no longer costs you the enrolment, and one the system destroys (a re-enrolment, a new fingerprint) now says so and points at where to turn it back on, instead of failing silently.
- The unlock wait no longer stutters: the wave used to be restarted from the beginning by any relayout behind it — the keyboard leaving, the Face ID sheet dismissing — so it went blank for about a second, twice, before settling.
- Unlocking no longer plays the same arrival twice. The screen behind the lock used to appear finished for one frame and only then float in.
- A send or exchange that fails now lets its wait leave instead of cutting it mid-wave, and a retry starts clean.
- Updates are checked at launch and applied before the app opens.

## extension 0.16.0 — 2026-09-28

- Approve in a dApp request window takes a click only once the window has been in front for three quarters of a second, and again after it loses focus. A page could predict where the window opens and time a double click so its second click landed on Approve; Reject is never delayed.
- The password re-prompt when adding an account no longer says the wallet was idle: closing a dApp approval window also clears the unlocked key.
- The wallet locks after five idle minutes even when a web page keeps opening approval windows: opening a wallet window no longer counts as activity or renews the unlocked session.
- An approval request no longer fails with "Operation cancelled" when the browser window sits across two monitors or partly off screen; the approval window opens where Chrome places it.
- Content scripts can no longer read or write the extension's local storage (the encrypted vault, the trusted sites); only the extension's own pages can.

- Sheets rise smoothly (they used to appear in place), on the iOS sheet's clock and curve, with no scrollbar down their edge; two sheets take turns instead of stacking, and closing the explorer picker no longer leaves the panel dimmed and unusable.
- Payments keeps only what is still waiting to be paid on its tab; the clock opens a page with every request. The + and the code icon stay.
- Home's tabs no longer move on load, and the underline waits for the web font before it travels.
- Bitcoin in Portfolio is the same column as mobile — the chart across the whole panel, Bitcoin's row, market data, About — instead of the token detail's content with the chart stopping three quarters across.
- An NFT whose image lives on `ipfs.io` (a gateway being shut down) loads again: images are read through a working gateway.
- Activity rows say what an interaction was, and the detail names the app.
- Payments, the first Powerup, on the side panel too: ask for USDC, show the request as a QR in a sheet, watch it settle.
- Send pays a payment request pasted under the recipient field (the side panel has no camera): locked review, who asked and what for, reference and memo on the transfer.

## extension 0.15.0 — 2026-09-15

- Sending from the wallet itself builds a v1 transaction on Solana Mainnet, as it already did on Devnet. Transaction V1 (SIMD-0385, up to 4096 bytes) activated on mainnet-beta at the start of epoch 1035, and a cluster that runs it accepts the larger transaction; before that it refused one at preflight.

## extension 0.14.1 — 2026-09-11

- Signing through Wallet Standard works again. 0.14.0 added a guard that refuses a transaction built for a network the wallet is not on, but it compared the cluster name a dApp sends (`devnet`, `mainnet-beta`, `solana:devnet`) against the wallet's own network ID (`solana-devnet`) and never found a match — every Wallet Standard request was refused as a network mismatch, on every network. The aliases are now recognised as the same network; an unknown or genuinely different network is still refused. Reported and fixed by @mcintyre94 (#128, #129).

## extension 0.14.0 — 2026-09-10 — Solana v1 transactions

- The wallet signs and sends Solana v1 transactions (SIMD-0296, up to 4096 bytes) that a dApp hands it, and advertises `supportedTransactionVersions: ['legacy', 0, 1]` to Wallet Standard apps. A transaction built for a network the wallet is not on is refused instead of signed. Off-chain message signing refuses v1 payloads, as the standard requires.
- Sending from the wallet itself now builds a v1 transaction on Solana Devnet. Mainnet keeps v0 until the feature activates there.
- A send that fails now says why: every RPC and program error the node can return is read by code and shown with its own message and a one-line detail (insufficient fee or rent, blockhash expired, network busy, compute exceeded, frozen account, program rejection with the program's own log line, and so on), instead of one generic failure.
- Accounts derived from your recovery phrase are wallets of their own. Wallets shows each one under the wallet it came from, tied by a rail, and a "Check derivables" step after recovery offers to import the funded ones. Any balance counts as funded, tokens included. Rescanning from Wallets answers on Wallets.
- Importing a seed phrase is paste-first: one Paste button, and Continue appears once the phrase is valid.
- Removing a wallet asks for the password again when the session's key has lapsed.
- Adding a wallet returns to wherever you started from.
- The explorer picker in a transaction's detail is laid out like every other sheet; the copy control on the "From" row matches the one on the transaction hash; in Send's review, "Change" sits next to the amount's label so every value lines up on the right.
- Transaction detail's developer row reads "Type", not "Helius Type".

## extension 0.13.2 — 2026-09-07

- Unlocking now caches the session key it was always meant to cache. The lock page was swapped out the instant the password was accepted, and that took with it the step that stored the key — so it was never stored at all.
- The unlock wave finishes instead of being cut off halfway, and the screen behind it arrives once rather than appearing and then animating.
- A send that fails lets its wait leave instead of cutting it mid-wave, so a retry starts clean.

## mobile 1.1.0 — 2026-09-03 — the redesign

- The whole app is redrawn: Home, Wallets, Activity, Send in four steps, token and NFT detail, Settings, onboarding and lock.
- Light and dark mode: Settings → Appearance (System / Light / Dark), persisted and applied live.
- Sending Bitcoin works. Every previous build failed before signing: a P2PKH input needs the transaction it spends, and no build ever had it. The wallet now reads it from the same public relays it broadcasts to, so no part of a Bitcoin send touches our servers.
- Derived accounts are wallets of their own, and you choose which to import.
- Developer mode returns: the screen follows the network you are standing on.
- The Powerups browser is closed for this release.

## extension 0.13.1 — 2026-09-03

- Sending Bitcoin from a wallet with many inputs no longer fails at the last step: the previous-transaction lookups go out a few at a time instead of all at once, which a public relay answers with a rate limit.

## extension 0.13.0 — 2026-09-03 — the extension becomes the mobile app, on the DOM

- The browser extension's side panel now draws the same screens as the mobile app — Home, Wallets, Activity, Send in four steps, token and NFT detail, Settings, onboarding and lock — with the same layout, copy and motion. Screens slide in from the right; sheets rise from the bottom.
- Light and dark mode on the extension: Settings → Appearance (System / Light / Dark), persisted and applied live.
- Developer mode on the extension: Settings → Developer Networks and Show unverified tokens, with the same behaviour as mobile; a wallet missing a test-network address gets it derived when the network is offered.
- The balance number is larger; the page cues sit to the right of the dots and turn the page when tapped; the Bitcoin page shows the wallet's actual BTC holding.
- NFT images that live on hotlink-guarded IPFS gateways now load on the extension.
- Send on Bitcoin broadcasts the signed transaction from the device to public relays (mempool.space, blockstream.info); an unknown outcome reads "Send unconfirmed", never "failed".
- Sending Bitcoin works. Every previous build failed before signing: a P2PKH input needs the transaction it spends, and no build ever had it. The wallet now reads it from the same public relays it broadcasts to, so no part of a Bitcoin send touches our servers.
- The web wallet is retired. The StealthEX bridge and the exchange surface are removed from every app pending the Powerups boundary work.
- Under the hood: MUI left the codebase; the extension kit is emotion on the shared tokens; screen logic lives once in `packages/shared` for both platforms; a parity gate in CI keeps the two apps in step.

## 1.2.0 — 2026-08-12 (web)

- Token detail for SPL tokens now shows the price chart and the Info/About sections, resolved by contract address (mint) when the token has no CoinGecko id. Unlisted tokens hide those sections cleanly.
- Bridge amounts are validated against the pair maximum before creating an exchange.
- A corrupt stored vault now fails closed (lock is never skipped) instead of being treated as a legacy plaintext wallet.
- The dApp approval router in the extension rejects malformed messages and unknown methods with a fixed protocol error.

## 0.9.1 — 2026-08

- Baseline entry: changelog introduced. Earlier history lives in the git log and merged pull requests.
