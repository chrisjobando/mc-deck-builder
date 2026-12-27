<script lang="ts">
  import { Link } from '@chrisjobando/obando-ui/svelte';
</script>

<svelte:head>
  <title>Privacy policy · MC Deckbuilder</title><meta
    name="description"
    content="How MC Deckbuilder handles account information, decks, multiplayer sessions and browser storage."
  />
</svelte:head>
<article class="mx-auto max-w-3xl space-y-8 leading-relaxed">
  <header class="space-y-3">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Privacy policy</h1>
    <p class="text-sm text-muted-foreground">
      Last updated: <time datetime="2026-12-27">December 27, 2026</time>
    </p>
    <p>
      MC Deckbuilder is an independent Marvel Champions deck-building app maintained by
      <Link class="font-semibold" href="https://github.com/chrisjobando" target="_top">
        chrisjobando
      </Link>. This policy explains what the app handles when you browse cards, sign in, save decks
      or play with a group.
    </p>
  </header>

  <section aria-labelledby="information" class="space-y-3">
    <h2 class="text-xl font-semibold" id="information">Information the app handles</h2>
    <p>You can browse public cards, heroes and public decks without creating an account.</p>
    <ul class="list-disc space-y-2 pl-6">
      <li>
        <strong>Accounts:</strong> your email address, display name, account identifiers, sign-in provider
        and, if supplied, a profile photo URL. Google or Discord sign-in supplies account identity details
        through Supabase Auth; the app does not request access to your contacts, files, servers or messages.
      </li>
      <li>
        <strong>Email sign-in:</strong> the server forwards your password and verification or recovery
        codes to Supabase Auth. Passwords are not stored in the app's player-profile tables. Verification
        and password-reset emails are sent to the address you provide.
      </li>
      <li>
        <strong>Your saved content:</strong> decks, sideboards, descriptions, strategy notes, selected
        products in your collection, game results and notes, campaign names, progress and archive status,
        and creation or update times.
      </li>
      <li>
        <strong>Multiplayer:</strong> session names and invite codes, membership, seat names, hero and
        aspect choices, deck selections, protected cards, handoff requests and session progress. Use nicknames
        rather than personal details for seats you manage.
      </li>
      <li>
        <strong>Technical information:</strong> hosting, authentication and other service providers receive
        information needed to handle requests, such as IP addresses, browser details, request times and
        errors. Their operational logs are separate from the decks and games you save.
      </li>
    </ul>
  </section>

  <section aria-labelledby="uses" class="space-y-3">
    <h2 class="text-xl font-semibold" id="uses">How information is used</h2>
    <p>
      Account information connects you to your saved content and controls access. Collection
      selections support ownership checks and shared card availability. Decks and game history
      support statistics, campaign progress and card suggestions. Your past card choices can
      personalize your own suggestions; they are kept separate from team recommendations.
    </p>
    <p>
      Recommendations use the app's own code and bundled model, not an external AI inference
      service. The app does not include advertising trackers or an analytics SDK.
    </p>
  </section>

  <section aria-labelledby="sharing" class="space-y-3">
    <h2 class="text-xl font-semibold" id="sharing">What other people can see</h2>
    <p>
      New decks are private. If you make a deck public, anyone with its link can view its name,
      author display name, hero, card list, sideboard, description and strategy notes. Making it
      private again cannot remove copies someone already saved or shared.
    </p>
    <p>
      Other members of a multiplayer session can see player display names and photos, managed seat
      names, hero and aspect picks, deck names, main-deck planning information, protected cards and
      shared product availability. Session sharing does not expose your account email, private
      strategy notes, sideboard or personal recommendation preferences.
    </p>
    <p>
      Manual game entries and campaigns are private to their owner. A result logged for a
      multiplayer session, including its notes, is shared with the players in that game. Game
      records can retain a snapshot of a played deck even after the original deck changes or is
      deleted. Avoid putting sensitive information in names, decks or shared notes.
    </p>
  </section>

  <section aria-labelledby="services" class="space-y-3">
    <h2 class="text-xl font-semibold" id="services">Services involved</h2>
    <ul class="list-disc space-y-2 pl-6">
      <li><strong>Vercel</strong> hosts the web app and handles web requests.</li>
      <li>
        <strong>Supabase</strong> provides authentication, database storage and multiplayer change notifications.
        Authorized app routes retrieve the session content; notifications do not contain deck or player
        details.
      </li>
      <li>
        <strong>Google or Discord</strong> handles sign-in if you choose that provider. You can manage
        the app's connection in that provider's account settings; disconnecting it does not delete your
        MC Deckbuilder data.
      </li>
      <li>
        <strong>Email delivery:</strong> Supabase sends account emails through the deployment's configured
        mail service. The setup documentation supports Resend SMTP; the actual delivery provider depends
        on that configuration.
      </li>
      <li>
        <strong>Cloudflare Turnstile, when enabled,</strong> checks for automated account requests. Its
        widget receives browser and network information on account pages where it appears.
      </li>
      <li>
        <strong>Sentry, when enabled,</strong> provides error alerts only, not session replay or usage
        tracking. Reports include the error category, time, whether the error occurred in your browser
        or on the server, and a route pattern instead of the actual page address. They exclude raw error
        text, email addresses, authentication tokens, invite codes, form data and saved content. When
        your browser sends a report directly, Sentry also receives your IP address and browser details.
        We configure Sentry to remove IP addresses and any location inferred from them before storing
        error reports.
      </li>
      <li>
        <strong>MarvelCDB and image hosts:</strong> importing a MarvelCDB link or ID makes a server-side
        request for that deck. It does not send your MC Deckbuilder password or saved collection to MarvelCDB.
        Card artwork and sign-in photos may load directly from external hosts, which receive your browser's
        image requests and associated network information.
      </li>
    </ul>
    <p>These providers handle information under their own privacy policies and service settings.</p>
  </section>

  <section aria-labelledby="storage" class="space-y-3">
    <h2 class="text-xl font-semibold" id="storage">Cookies and browser storage</h2>
    <p>
      Essential cookies keep you signed in, protect account forms and finish sign-in redirects. An
      email cookie prefills account forms for up to 15 minutes; the form-protection cookie lasts up
      to an hour, and the sign-in return cookie up to 10 minutes. Authentication also uses session
      and sign-in verification cookies.
    </p>
    <p>
      Local storage remembers your theme and accepted or dismissed card suggestions. Session storage
      briefly remembers a newly saved game result when moving between pages. Some preferences are
      keyed to your account but remain in this browser. Signing out does not clear all these
      preferences.
    </p>
    <p>
      Older versions kept a list of campaigns you hid in this browser. In All campaigns, you can
      sync matching entries to your account or discard the old list. Nothing is imported unless you
      choose to sync, and campaigns you’ve restored stay visible.
    </p>
    <p>
      You can clear the site's cookies and storage in your browser settings. This can sign you out
      and reset local preferences; it does not delete server-stored decks, games or account
      information.
    </p>
  </section>

  <section aria-labelledby="controls" class="space-y-3">
    <h2 class="text-xl font-semibold" id="controls">Your controls and data retention</h2>
    <p>
      In <Link class="font-semibold" href="/profile">Profile &amp; settings</Link>, you can change
      your display name, choose initials instead of your sign-in photo, change your password and
      reset local suggestion preferences. You can edit your collection, make decks private, and
      delete decks or game results you recorded using their respective screens.
    </p>
    <p>
      You can rename, archive, restore or delete your campaigns. Archiving and restoring apply
      across devices signed in to your account. Deleting a campaign permanently removes its progress
      but keeps the logged games and sessions. They’re no longer linked to the campaign.
    </p>
    <p>
      Saved information remains until removed through available controls or maintenance; the app
      does not automatically expire inactive accounts or saved content. Deleting a shared game
      removes that result from everyone's history, but does not delete their decks. Provider logs
      and backups follow the providers' own retention settings and may outlast removal from the live
      app.
    </p>
    <p>
      The app currently has no self-service account-deletion control. Signing out, clearing browser
      storage or revoking Google or Discord access does not delete the account or its saved data. Do
      not post passwords, recovery codes or other private information in public repository issues.
    </p>
    <p>
      Privacy and account-data questions can be sent to
      <Link
        class="font-semibold [overflow-wrap:anywhere]"
        href="mailto:obando-app-support@googlegroups.com"
      >
        obando-app-support@googlegroups.com
      </Link>. Do not send passwords, recovery codes or authentication tokens. Contacting support
      does not automatically delete your account or shared content.
    </p>
  </section>

  <section aria-labelledby="updates" class="space-y-3">
    <h2 class="text-xl font-semibold" id="updates">Policy updates</h2>
    <p>Changes to this policy will appear on this page with an updated date.</p>
  </section>
</article>
