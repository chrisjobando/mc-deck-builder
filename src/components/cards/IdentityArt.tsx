import { useLayoutEffect, useRef, useState } from 'react';

import { playCardFlight } from '@/components/cards/cardFlight';
import { cn } from '@/lib/utils';

type Face = { landscape: boolean; src: string };

export default function IdentityArt({ alt, className, src }: Props) {
  const [face, setFace] = useState<Face>({ src, landscape: false });
  const [failed, setFailed] = useState<string>();
  const image = useRef<HTMLImageElement>(null);
  const previous = useRef<PlacedFace | null>(null);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = null;
    const current = image.current;
    if (!from || !current?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const to = { ...face, box: current.getBoundingClientRect() };
    if (!from.box.width || !to.box.width) return;

    const motion = from.landscape !== to.landscape ? bookTurn(from, to) : flipTurn(from, to);
    const finish = playCardFlight(motion.layer, motion.frames, motion.duration, () => {
      current.style.removeProperty('visibility');
    });
    if (finish) current.style.visibility = 'hidden';
    return finish;
  }, [face]);

  function show(next: HTMLImageElement) {
    if (!next.naturalWidth) {
      setFailed(src);
      return;
    }
    const landscape = next.naturalWidth > next.naturalHeight;
    if (src === face.src && landscape === face.landscape) return;
    if (
      image.current?.naturalWidth &&
      src !== face.src &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      previous.current = { ...face, box: image.current.getBoundingClientRect() };
    }
    setFace({ src, landscape });
  }

  const replacement = src !== face.src && failed !== src && (
    <img
      alt=""
      hidden
      key={src}
      onError={() => setFailed(src)}
      onLoad={(event) => show(event.currentTarget)}
      src={src}
    />
  );

  if (failed === src || failed === face.src) {
    return (
      <span
        className={cn(
          'grid aspect-[5/7] w-full place-items-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground',
          className
        )}
      >
        {alt ? `${alt} · ` : ''}
        {failed === src ? 'Artwork unavailable' : 'Loading artwork…'}
        {replacement}
      </span>
    );
  }

  return (
    <span className={cn('mc-tilt block w-fit max-w-full', className)} key={face.src}>
      <img
        alt={alt}
        className={cn(
          face.landscape ? 'aspect-[7/5]' : 'aspect-[5/7]',
          'max-h-[inherit] rounded-[inherit] object-contain'
        )}
        loading="lazy"
        onError={() => setFailed(face.src)}
        onLoad={(event) => {
          if (src === face.src) show(event.currentTarget);
        }}
        ref={(art) => {
          image.current = art;
          if (art?.complete && src === face.src) show(art);
        }}
        src={face.src}
      />
      {replacement}
    </span>
  );
}

type PlacedFace = Face & { box: DOMRect };
type Props = { alt: string; className?: string; src: string };

function art(src: string) {
  const image = new Image();
  image.alt = '';
  image.src = src;
  image.className = 'absolute inset-0 size-full rounded-lg object-contain backface-hidden';
  return image;
}

function bookTurn(from: PlacedFace, to: PlacedFace) {
  const opening = to.landscape;
  const wide = opening ? to : from;
  const cover = opening ? from : to;
  const layer = frame(wide.box);
  layer.style.transformOrigin = '25% 50%';
  layer.style.perspective = '1100px';

  // The portrait is the cover on the back of the right page, hinged at the center.
  const left = art(wide.src);
  left.style.clipPath = 'inset(0 50% 0 0)';
  const leaf = document.createElement('div');
  leaf.className = 'absolute inset-y-0 right-0 w-1/2 origin-left transform-3d';
  const right = document.createElement('div');
  right.className = 'absolute inset-0 overflow-hidden backface-hidden';
  const page = art(wide.src);
  page.style.width = '200%';
  page.style.maxWidth = 'none';
  page.style.left = '-100%';
  right.append(page);
  const front = art(cover.src);
  front.style.transform = 'rotateY(180deg)';
  leaf.append(right, front);
  layer.append(left, leaf);

  const dx = cover.box.left + cover.box.width / 2 - (wide.box.left + wide.box.width / 4);
  const dy = cover.box.top + cover.box.height / 2 - (wide.box.top + wide.box.height / 2);
  const duration = 520;
  const closed = `translate(${dx}px, ${dy}px) scale(${cover.box.height / wide.box.height})`;
  const frames = opening
    ? [
        { transform: closed, easing: 'ease-out' },
        { transform: 'none', offset: 0.68 },
        { transform: 'none' },
      ]
    : [
        { transform: 'none' },
        { transform: 'none', offset: 0.32, easing: 'ease-in' },
        { transform: closed },
      ];
  leaf.animate([{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], {
    duration,
    direction: opening ? 'normal' : 'reverse',
    easing: 'ease-in-out',
    fill: 'both',
  });
  return { duration, frames, layer };
}

function flipTurn(from: PlacedFace, to: PlacedFace) {
  const layer = frame(to.box);
  const back = art(to.src);
  back.style.transform = 'rotateY(180deg)';
  layer.append(art(from.src), back);
  const dx = from.box.left + from.box.width / 2 - (to.box.left + to.box.width / 2);
  const dy = from.box.top + from.box.height / 2 - (to.box.top + to.box.height / 2);
  return {
    duration: 380,
    frames: [
      {
        transform: `translate(${dx}px, ${dy}px) perspective(1500px) rotateY(0deg)`,
        easing: 'ease-in',
      },
      {
        transform: 'translate(0, -2px) perspective(1500px) rotateY(90deg) scale(1.02)',
        easing: 'ease-out',
      },
      { transform: 'translate(0, 0) perspective(1500px) rotateY(180deg)' },
    ],
    layer,
  };
}

function frame(box: DOMRect) {
  const layer = document.createElement('div');
  layer.className = 'transform-3d';
  Object.assign(layer.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  return layer;
}
