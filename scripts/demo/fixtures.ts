import { groupPrintings } from '@/lib/cardPool';
import { createDeckCatalog, prepareDeck } from '@/lib/deckInput';
import { gameSnapshot } from '@/lib/games';

import type { DeckCard, HeroCard } from '@/lib/db';
import type { testDatabase } from '@/lib/db/testDatabase';
import type { SavedDeck } from '@/lib/deckRequest';

export const PLAYERS = [
  { id: 'ada', name: 'Ada', packs: ['cap', 'wsp', 'trors', 'deadpool'] },
  { id: 'ben', name: 'Ben', packs: ['thor', 'hlk'] },
  { id: 'cam', name: 'Cam', packs: ['msm', 'drs', 'sm'] },
  { id: 'dee', name: 'Dee', packs: [] },
].map((player) => ({
  ...player,
  authId: crypto.randomUUID(),
  email: `${player.id}@example.invalid`,
}));

export async function seed({ call, db, migrate }: ReturnType<typeof testDatabase>) {
  // Only locally generated UUIDs go into the disposable Supabase Auth stand-in.
  const accounts = PLAYERS.map(({ authId }) => `('${authId}')`);
  await migrate(`insert into auth.users(id) values ${accounts.join(',')}`);
  for (const { authId, email, id, name, packs } of PLAYERS) {
    await db.query('insert into users(id,email,name,"ownedPacks") values ($1,$2,$3,$4)', [
      id,
      email,
      name,
      packs,
    ]);
    await db.query('insert into user_auth_links(user_id,auth_user_id) values ($1,$2)', [
      id,
      authId,
    ]);
  }

  // Small synthetic catalog with one local rectangle. No artwork or player data are downloaded.
  await db.exec(`
    insert into hero_cards(id,name,health,pack_code,pack_name) values
      ('01001a','Spider-Man',10,'core','Core Set'),
      ('01010a','Captain Marvel',12,'core','Core Set'),
      ('01019a','She-Hulk',15,'core','Core Set'),
      ('01029a','Iron Man',9,'core','Core Set'),
      ('01040a','Black Panther',11,'core','Core Set'),
      ('13001a','Wasp',11,'wsp','Wasp');
    insert into hero_identities(id,hero_id,identity_type,name,hand_size)
      select id,id,case when id='13001a' then 'hero_1' else 'hero' end,name,5 from hero_cards;
    insert into hero_identities(id,hero_id,identity_type,name,hand_size) values
      ('01001b','01001a','alter_ego','Peter Parker',6),
      ('01010b','01010a','alter_ego','Carol Danvers',6),
      ('01019b','01019a','alter_ego','Jennifer Walters',6),
      ('01029b','01029a','alter_ego','Tony Stark',6),
      ('01040b','01040a','alter_ego','T''Challa',6),
      ('13001b','13001a','alter_ego','Nadia Van Dyne',6),
      ('13001c','13001a','hero_2','Wasp',5);
    insert into deck_cards(id,name,type,hero_id,pack_code,pack_name,set_type,set_position,quantity,cost)
      select h.id || '-' || n,h.name || ' ' || title,kind,h.id,h.pack_code,h.pack_name,'hero',n,3,n%4
      from hero_cards h cross join (values
        (1,'Rescue','event'),(2,'Training','upgrade'),(3,'Headquarters','support'),
        (4,'Counterattack','event'),(5,'Team-Up','event')
      ) kit(n,title,kind);
    insert into deck_cards(id,name,type,aspect,cost,quantity,pack_code,pack_name,resource_mental)
      select id,title,kind,aspect,cost,copies,'core','Core Set',1 from (values
        ('kit','Field Kit','upgrade','Basic',1,3),
        ('base','Operations Base','support','Basic',2,3),
        ('scout','Scouting Run','event','Basic',1,3),
        ('backup','Backup Plan','event','Basic',0,3),
        ('reserve','Last Reserve','resource','Basic',null,1),
        ('rush','Head Start','event','Aggression',1,3),
        ('charge','Full Charge','event','Aggression',2,3),
        ('aim','Steady Aim','upgrade','Aggression',1,3),
        ('strike','First Strike','event','Aggression',3,3),
        ('case','Open Case','support','Justice',2,3),
        ('search','Search Party','event','Justice',2,3),
        ('trail','Cold Trail','event','Justice',1,3),
        ('clue','Hidden Clue','upgrade','Justice',0,3),
        ('signal','Signal Boost','support','Leadership',2,3),
        ('rally','Rally Point','support','Leadership',1,3),
        ('assist','Ready Assist','event','Leadership',0,3),
        ('partner','Field Partner','ally','Leadership',3,3),
        ('guard','Night Guard','ally','Protection',3,3),
        ('intercept','Intercept','event','Protection',1,3),
        ('cover','Take Cover','event','Protection',0,3),
        ('armor','Light Armor','upgrade','Protection',1,3)
      ) cards(id,title,kind,aspect,cost,copies);
    update deck_cards set text =
      '<b>Action:</b> Exhaust Field Kit: choose a friendly character. That character gets +1 THW for this phase. (Local sample rules.)'
      where id = 'kit';
    insert into synced_packs(code,name,position,known,total,data_hash)
      select pack_code,pack_name,1,count(*),count(*),'sample' from deck_cards group by pack_code,pack_name;
    insert into encounter_cards(id,name,type,set_code,set_type,set_name,pack_name)
      select code,title,kind,code,kind,title,'Core Set' from (values
        ('rhino','Rhino','villain'),('klaw','Klaw','villain'),('ultron','Ultron','villain'),
        ('bomb_scare','Bomb Scare','modular'),('masters_of_evil','Masters of Evil','modular')
      ) encounters(code,title,kind);
    insert into encounter_cards(id,name,type,set_code,set_type,set_name,pack_name)
      values ('practice','Training Grounds','villain','practice','villain','Training Grounds','Practice Pack');
    update hero_identities set image_url = '/_preview/card-placeholder.svg?identity=' || id;
    update deck_cards set image_url = '/_preview/card-placeholder.svg';
    update encounter_cards set image_url = '/_preview/card-placeholder.svg';
  `);

  const pool = groupPrintings(await call<DeckCard[]>('mc_cards', { p_scope: 'all' }));
  const heroes = await call<Pick<HeroCard, 'id' | 'isMultiAspect' | 'name'>[]>('mc_heroes');
  const catalog = createDeckCatalog(pool, heroes);
  for (const [owner, name, heroCardId, aspect] of [
    ['ada', 'Night Watch', '01001a', 'Justice'],
    ['ben', 'Maximum Impact', '01019a', 'Aggression'],
    ['cam', 'Flight Crew', '01010a', 'Leadership'],
  ]) {
    const cards = pool
      .filter((card) => card.aspect === 'Basic' || card.aspect === aspect)
      .map(({ id, quantity }) => ({ cardId: id, quantity }));
    const { data, validation } = prepareDeck(
      { name, heroCardId, aspects: [aspect], cards },
      catalog
    );
    if (!validation.valid) throw new Error(`Invalid sample deck: ${name}`);
    const deck = await call<SavedDeck>('mc_save_deck', { p_owner: owner, p_data: data });
    const game = await call<{ error: string } | { id: string }>('mc_game_record', {
      p_owner: owner,
      p_game: {
        playedOn: new Date().toISOString().slice(0, 10),
        won: owner !== 'ben',
        expert: false,
        villainSetCode: 'rhino',
        villainName: 'Rhino',
        modularSetCodes: ['standard', 'bomb_scare'],
        version: deck.updatedAt,
      },
      p_players: [
        {
          userId: owner,
          heroCardId,
          heroName: catalog.heroes.get(heroCardId)?.name,
          aspects: data.aspects,
          deckId: deck.id,
          cards: gameSnapshot(heroCardId, data.cards, pool),
        },
      ],
    });
    if ('error' in game) throw new Error(`Could not seed game: ${game.error}`);
  }

  await db.exec(`
    insert into sessions(host_id,invite_code,name,status,villain_set_code) values
      ('ada','ABC123','Open table','draft','klaw'),
      ('ada','DEF456','Team practice','drafting','rhino');
    insert into session_participants(session_id,user_id)
      select s.id,u.id from sessions s cross join users u
      where u.id = 'ada' or (s.invite_code = 'DEF456' and u.id in ('ben','cam'));
  `);
}
