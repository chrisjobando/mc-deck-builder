<script lang="ts">
  import { Button, FeedbackCaption } from '@chrisjobando/obando-ui/svelte';
  import { Bookmark } from '@lucide/svelte';
  import { onMount } from 'svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import CardImage from '@/components/cards/CardImage.svelte';
  import CardTextOnly from '@/components/cards/CardTextOnly.svelte';
  import HeroHeaderStrip from '@/components/cards/HeroHeaderStrip.svelte';
  import TypeChip from '@/components/cards/TypeChip.svelte';
  import CardsShowcase from '@/components/design/CardsShowcase.svelte';
  import ComponentsShowcase from '@/components/design/ComponentsShowcase.svelte';
  import GlyphGrid from '@/components/design/GlyphGrid.svelte';
  import Section from '@/components/design/Section.svelte';
  import Subsection from '@/components/design/Subsection.svelte';
  import Swatch from '@/components/design/Swatch.svelte';
  import { formatCardText } from '@/lib/cardFormatting';
  const themeTokens = [
    { label: 'Background', token: '--background', className: 'bg-background border' },
    { label: 'Foreground', token: '--foreground', className: 'bg-foreground' },
    { label: 'Card', token: '--card', className: 'bg-card border' },
    { label: 'Muted', token: '--muted', className: 'bg-muted' },
    { label: 'Primary', token: '--primary', className: 'bg-primary' },
    { label: 'Secondary', token: '--secondary', className: 'bg-secondary' },
    { label: 'Accent', token: '--accent', className: 'bg-accent' },
    { label: 'Destructive', token: '--destructive', className: 'bg-destructive' },
    { label: 'Border', token: '--border', className: 'bg-border' },
    { label: 'Ring', token: '--ring', className: 'bg-ring' },
  ];

  const aspects = [
    { label: 'Aggression', token: '--color-aspect-aggression', className: 'bg-aspect-aggression' },
    { label: 'Justice', token: '--color-aspect-justice', className: 'bg-aspect-justice' },
    { label: 'Leadership', token: '--color-aspect-leadership', className: 'bg-aspect-leadership' },
    { label: 'Protection', token: '--color-aspect-protection', className: 'bg-aspect-protection' },
    { label: 'Pool', token: '--color-aspect-pool', className: 'bg-aspect-pool' },
    { label: 'Basic', token: '--color-aspect-basic', className: 'bg-aspect-basic' },
    { label: 'Hero', token: '--color-aspect-hero', className: 'bg-aspect-hero' },
  ];

  const radii = [
    { label: 'sm', className: 'rounded-sm' },
    { label: 'md', className: 'rounded-md' },
    { label: 'lg', className: 'rounded-lg' },
    { label: 'xl', className: 'rounded-xl' },
    { label: '2xl', className: 'rounded-2xl' },
    { label: 'full', className: 'rounded-full' },
  ];

  const spacing = [1, 2, 3, 4, 5, 6, 8];

  const sampleCardText = formatCardText(
    '[[hero action]] Spend 1 [energy] [mental] or [physical] resource → draw a card. If you control a [unique] ally, draw 2 instead.\n[[response]] After this character defeats an enemy, ready them.'
  );

  const navItems = [
    { id: 'foundations', label: 'Foundations' },
    { id: 'components', label: 'Components' },
    { id: 'marvel', label: 'Marvel-specific' },
    { id: 'cards', label: 'Cards & data viz' },
    { id: 'motion', label: 'Interaction states' },
  ];

  // Sample cards for the showcase. Most have real hallofheroes URLs to demo
  // CardImage with actual art; one is left imageUrl: null so the CardTextOnly
  // fallback path is also visible in the same grid.
  const sampleCards = [
    {
      aspect: 'Leadership',
      cost: 2,
      deckLimit: 3,
      id: 's1',
      quantity: 1,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58003.jpg',
      isUnique: false,
      name: 'Make the Call',
      text: '[[hero action]] Search your deck for an [unique] ally and put it into play. Shuffle your deck.',
      traits: 'S.H.I.E.L.D.',
      type: 'event',
    },
    {
      aspect: 'Aggression',
      cost: 3,
      deckLimit: 3,
      id: 's2',
      quantity: 3,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58004.jpg',
      isUnique: false,
      name: 'Relentless Assault',
      text: '[[hero action]] You make two basic attacks against the same enemy.',
      traits: null,
      type: 'event',
    },
    {
      aspect: 'Justice',
      cost: 1,
      deckLimit: 3,
      id: 's3',
      quantity: 2,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58005.jpg',
      isUnique: false,
      name: 'For Justice!',
      text: '[[hero action]] Choose a scheme. Remove 1 threat from it for each [hero] symbol present. Draw a card.',
      traits: null,
      type: 'event',
    },
    {
      aspect: 'Protection',
      cost: 0,
      deckLimit: 3,
      id: 's4',
      quantity: 2,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58016.jpg',
      isUnique: false,
      name: 'The Best Defense…',
      text: '[[interrupt]] When the villain initiates an attack against you, discard 1 card from your hand to prevent 2 damage.',
      traits: null,
      type: 'event',
    },
    {
      aspect: 'Leadership',
      attack: 2,
      attackConsequential: 1,
      cost: 4,
      deckLimit: 1,
      health: 3,
      id: 's5',
      quantity: 1,
      thwart: 2,
      thwartConsequential: 1,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2019/12/peter0a.jpg',
      isUnique: true,
      name: 'Nick Fury',
      text: 'When Nick Fury enters play, draw 3 cards.',
      traits: 'S.H.I.E.L.D. Leader.',
      type: 'ally',
    },
    {
      aspect: 'Basic',
      cost: null,
      deckLimit: 1,
      id: 's6',
      quantity: 2,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58006.jpg',
      isUnique: false,
      name: 'Energy',
      text: null,
      traits: null,
      type: 'resource',
    },
    {
      aspect: 'Pool',
      cost: 2,
      deckLimit: 3,
      id: 's7',
      quantity: 1,
      imageUrl: 'https://hallofheroeslcg.com/wp-content/uploads/2026/03/58002.jpg',
      isUnique: false,
      name: 'Chimichangas',
      text: '[[hero action]] You heal 2 damage and draw a card. (Deadpool only.)',
      traits: 'Item.',
      type: 'upgrade',
    },
    {
      aspect: 'Aggression',
      cost: 2,
      deckLimit: 3,
      id: 's8',
      quantity: 3,
      imageUrl: null,
      isUnique: false,
      name: 'Skilled Strike',
      text: '[[hero action]] You make a basic attack. The attack deals +2 damage.',
      traits: null,
      type: 'event',
    },
  ].map((card) => ({ heroId: null, ...card }));

  const sampleHero = {
    health: 10,
    id: 'sample-hero',
    name: 'Ant-Man',
    packName: 'Ant-Man Hero Pack',
  };
  // Three-identity hero to exercise multi-identity layout (hero + hero_2 +
  // alter_ego). Hand size shows first on every identity; hero-side identities
  // expose attack/thwart/defense; alter-ego exposes recover.
  const sampleIdentities = [
    {
      attack: 2,
      defense: 2,
      handSize: 6,
      id: 'sample-hero-a',
      identityType: 'hero',
      imageUrl: null,
      name: 'Ant-Man',
      recover: null,
      text: '[[hero action]] Change size to flip to your Giant-Man form.',
      thwart: 1,
      traits: 'Avenger. Tech.',
    },
    {
      attack: 3,
      defense: 1,
      handSize: 4,
      id: 'sample-hero-b',
      identityType: 'hero_2',
      imageUrl: null,
      name: 'Giant-Man',
      recover: null,
      text: '[[hero action]] Change size to flip to your Ant-Man form.',
      thwart: 2,
      traits: 'Avenger. Tech.',
    },
    {
      attack: null,
      defense: null,
      handSize: 5,
      id: 'sample-hero-c',
      identityType: 'alter_ego',
      imageUrl: null,
      name: 'Scott Lang',
      recover: 3,
      text: '[[interrupt]] When you flip to your hero form, draw a card.',
      thwart: null,
      traits: 'Tech. Criminal.',
    },
  ];

  let activeSection = $state('foundations');
  let slowArtwork = $state(false);
  onMount(() => {
    const sections = document.querySelectorAll<HTMLElement>('[data-section]');
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) activeSection = visible[0].target.id;
      },
      { rootMargin: '-30% 0px -60% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    sections.forEach((section) => observer.observe(section));
    const updateHash = () => {
      activeSection = location.hash.slice(1) || 'foundations';
    };
    updateHash();
    window.addEventListener('hashchange', updateHash);
    return () => {
      observer.disconnect();
      window.removeEventListener('hashchange', updateHash);
    };
  });
</script>

<svelte:head><title>Design system · MC Deckbuilder</title></svelte:head>
<div class="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
  <aside class="hidden lg:sticky lg:top-24 lg:block lg:self-start">
    <div class="space-y-1">
      <div class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        MC Deckbuilder
      </div>
      <h1 class="text-xl font-semibold tracking-tight text-foreground">Obando UI</h1>
      <p class="text-xs text-muted-foreground">Tokens, components, and effects.</p>
    </div>
    <nav class="mt-6 space-y-1">
      {#each navItems as item (item.id)}<a
          class={[
            'block rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&.is-active]:bg-muted [&.is-active]:text-foreground',
            { 'is-active': activeSection === item.id },
          ]}
          data-section-link
          href={`#${item.id}`}
        >
          {item.label}
        </a>{/each}
    </nav>
  </aside>

  <div class="min-w-0">
    <header class="mb-8 space-y-3 lg:hidden">
      <div class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        MC Deckbuilder
      </div>
      <h1 class="text-3xl font-semibold tracking-tight text-foreground">Obando UI</h1>
      <p class="max-w-xl text-sm text-muted-foreground">Tokens, components, and effects.</p>
    </header>

    <Section
      description="Obando UI provides the theme and typography. Aspect colors and card glyphs belong to Marvel Champions."
      id="foundations"
      title="Foundations"
    >
      <Subsection description="Obando UI colors mapped to app roles." title="Theme palette">
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {#each themeTokens as t (t.token)}<Swatch
              class={t.className}
              label={t.label}
              token={t.token}
            />{/each}
        </div>
      </Subsection>

      <Subsection description="Hero deckbuilding aspects." title="Marvel aspects">
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {#each aspects as a (a.token)}<Swatch
              class={a.className}
              label={a.label}
              token={a.token}
            />{/each}
        </div>
      </Subsection>

      <Subsection description="Outfit headings and IBM Plex Sans body text." title="Typography">
        <div class="ob-surface ob-stack">
          <div class="font-heading text-5xl font-semibold tracking-tight">
            Display · 5xl semibold
          </div>
          <div class="font-heading text-3xl font-semibold tracking-tight">Heading 1 · 3xl</div>
          <div class="font-heading text-2xl font-semibold tracking-tight">Heading 2 · 2xl</div>
          <div class="font-heading text-xl font-medium">Heading 3 · xl</div>
          <div class="text-lg">Lead · lg</div>
          <div class="text-base">Body · base. The quick brown fox jumps over the lazy Hulk.</div>
          <div class="text-sm text-muted-foreground">Small · sm muted-foreground</div>
          <code class="block font-mono text-xs text-muted-foreground">monospace · 12px</code>
          <div class="flex flex-wrap gap-3 pt-2 text-base">
            <span class="font-light">Light</span>
            <span class="font-normal">Regular</span>
            <span class="font-medium">Medium</span>
            <span class="font-semibold">Semibold</span>
            <span class="font-bold">Bold</span>
          </div>
        </div>
      </Subsection>

      <Subsection title="Radii">
        <div class="flex flex-wrap items-end gap-4">
          {#each radii as r (r.label)}<div class="space-y-2 text-center">
              <div class={['size-16 border border-border bg-muted', r.className]}></div>
              <code class="block font-mono text-[11px] text-muted-foreground">{r.label}</code>
            </div>{/each}
        </div>
      </Subsection>

      <Subsection title="Spacing">
        <div class="flex flex-wrap items-end gap-4">
          {#each spacing as s (s)}<div class="space-y-2 text-center">
              <div
                class="bg-primary"
                style={`width: var(--ob-space-${s}); height: var(--ob-space-${s});`}
              ></div>
              <code class="block font-mono text-[11px] text-muted-foreground">{s} · {s * 4}px</code>
            </div>{/each}
        </div>
      </Subsection>
    </Section>

    <Section
      description="Native Obando UI controls and Svelte overlays. Use Tab to move focus and Escape to dismiss an overlay."
      id="components"
      title="Components"
    >
      <ComponentsShowcase />
    </Section>

    <Section
      description="Brand-layer pieces unique to Marvel Champions: glyph icons, aspect chips, card-type chips, and live-formatted card text."
      id="marvel"
      title="Marvel-specific"
    >
      <Subsection
        description="Marvel LCG icons rendered via the .marvel-glyph class."
        title="Glyph font"
      >
        <GlyphGrid />
      </Subsection>

      <Subsection description="Badges painted with the aspect tokens." title="Aspect chips">
        <div class="flex flex-wrap gap-2">
          {#each aspects as a (a.token)}<AspectChip aspect={a.label} />{/each}
        </div>
      </Subsection>

      <Subsection
        description="Routed through formatCardText() from src/lib/cardFormatting.ts."
        title="Formatted card text"
      >
        <div class="ob-surface">
          <!-- eslint-disable-next-line svelte/no-at-html-tags -- Escaped and formatted by formatCardText. -->
          <div class="text-base leading-relaxed text-foreground">{@html sampleCardText}</div>
        </div>
      </Subsection>
    </Section>

    <Section
      description="Reusable building blocks for /browse, /heroes, /decks, and the deck builder."
      id="cards"
      title="Cards & data viz"
    >
      <Subsection
        description="AspectChip + TypeChip render label-only pills with CSS-variable backgrounds (single source of truth in global.css)."
        title="Chips (real components)"
      >
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <AspectChip aspect="Aggression" />
            <AspectChip aspect="Justice" />
            <AspectChip aspect="Leadership" />
            <AspectChip aspect="Protection" />
            <AspectChip aspect="Pool" />
            <AspectChip aspect="Basic" />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <TypeChip type="ally" />
            <TypeChip type="event" />
            <TypeChip type="support" />
            <TypeChip type="upgrade" />
            <TypeChip type="resource" />
            <TypeChip type="player_side_scheme" />
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>xs size →</span>
            <AspectChip aspect="Aggression" size="xs" />
            <TypeChip size="xs" type="ally" />
          </div>
        </div>
      </Subsection>

      <Subsection
        description="CardImage renders the imageUrl when set; otherwise falls through to CardTextOnly. Top row: real images. Bottom row: text-only fallback."
        title="Card image + text fallback"
      >
        <div class="space-y-3">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            <CardImage card={sampleCards[0]} />
            <CardImage card={sampleCards[4]} />
            <CardImage card={sampleCards[6]} />
            <CardImage card={sampleCards[7]} />
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            <CardTextOnly card={sampleCards[0]} />
            <CardTextOnly card={sampleCards[1]} />
            <CardTextOnly card={sampleCards[2]} />
            <CardTextOnly card={sampleCards[6]} />
          </div>
        </div>
      </Subsection>

      <Subsection
        description="Hover a tile to preview, click to open the detail dialog. The Add button updates the deck pane on the right."
        title="CardTile pool + DeckPane (interactive)"
      >
        <CardsShowcase samples={sampleCards} />
      </Subsection>

      <Subsection
        description="Single identity preview with a side flip (hero ⟷ alter-ego) and a mode switcher when a side has multiple forms. Click the preview for the detail modal."
        title="HeroHeaderStrip"
      >
        <HeroHeaderStrip hero={sampleHero} identities={sampleIdentities} />
      </Subsection>

      <Subsection
        description="Used for 'no decks yet' / 'no results' on browse, decks, and search."
        title="EmptyState"
      >
        <EmptyState
          action={{ href: '/build', label: 'Build a deck' }}
          body="Get started by creating your first deck — pick a hero, an aspect, and start adding cards."
          icon={Bookmark}
          title="No decks yet"
        />
      </Subsection>

      <Subsection
        description="Inline errors use the Obando UI error notice and an alert role."
        title="ErrorAlert"
      >
        <ErrorAlert
          description="Your invite code did not match any active session. Double-check the 6-character code and try again."
          title="Session not found"
        />
      </Subsection>
    </Section>

    <Section
      description="Hover to see the offset shadow. Press to see the inset state. Turn on reduced motion to remove transitions and background movement."
      id="motion"
      title="Interaction states"
    >
      <div class="ob-surface ob-cluster">
        <a class="ob-button" href="/build"><span>Build a deck</span></a>
        <a class="ob-button" data-variant="secondary" href="/browse"><span>Browse cards</span></a>
        <Button busy><FeedbackCaption phase="sending" label="Saving…" /></Button>
        <a class="mc-action" href="https://ui.chrisobando.dev/" target="_top">
          Obando UI reference
        </a>
      </div>
      <Subsection
        description="Check a long card name at phone width. Enable reduced motion on your device to compare the static loading state."
        title="Loading and motion"
      >
        <div class="flex items-start gap-4">
          <div
            aria-hidden="true"
            class="mc-art aspect-[5/7] w-24 shrink-0"
            id="art-preview"
            data-loading={slowArtwork}
          ></div>
          <div class="min-w-0 space-y-2">
            <strong class="block max-w-52 [overflow-wrap:anywhere]">
              An Unexpected Turn of Events at the End of the Night
            </strong>
            <p class="text-sm motion-reduce:hidden">Motion enabled</p>
            <p class="hidden text-sm motion-reduce:block">Reduced motion</p>
            <Button
              aria-pressed={slowArtwork}
              variant="secondary"
              id="toggle-preview"
              onclick={() => (slowArtwork = !slowArtwork)}
            >
              Preview slow artwork
            </Button>
          </div>
        </div>
      </Subsection>
    </Section>
  </div>
</div>
