export type Face = { landscape: boolean; src: string };
export type PlacedFace = Face & { box: DOMRect };

function art(src: string) {
  const image = new Image();
  image.alt = '';
  image.src = src;
  image.className = 'absolute inset-0 size-full rounded-lg object-contain backface-hidden';
  return image;
}

export function bookTurn(from: PlacedFace, to: PlacedFace) {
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

export function flipTurn(from: PlacedFace, to: PlacedFace) {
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
