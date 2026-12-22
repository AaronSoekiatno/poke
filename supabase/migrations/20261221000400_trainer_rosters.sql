-- National Dex IDs in source order. Use the final listed evolution, map
-- nicknames and forms to species, and keep the first occurrence of each six.
-- Liko has only five entries. Tobias includes the supplied unconfirmed Mewtwo.
with rosters(name, generation, trainer_role, species) as (
  values
    ('Ash Ketchum · Kanto', 1, 'Protagonist / League Champion', array[25, 6, 1, 7, 143, 131]),
    ('Gary Oak · Kanto', 1, 'Rival', array[9, 59, 197, 466, 212, 34]),
    ('Giovanni · Kanto', 1, 'Team Rocket Boss', array[53, 112, 34, 115, 430, 150]),
    ('Jessie · Kanto', 1, 'Team Rocket Trio', array[24, 202, 336, 711, 592, 469]),
    ('James · Kanto', 1, 'Team Rocket Trio', array[110, 71, 358, 439, 455, 591]),
    ('Lance · Kanto', 1, 'Elite Four / Champion', array[149, 130, 142, 6, 635, 148]),
    ('Lorelei · Kanto', 1, 'Elite Four', array[131, 87, 91, 124, 80, 90]),
    ('Bruno · Kanto', 1, 'Elite Four', array[68, 95, 107, 106, 208, 217]),
    ('Agatha · Kanto', 1, 'Elite Four', array[94, 24, 42, 200, 169, 356]),
    ('Ritchie · Kanto', 1, 'Rival', array[25, 5, 12, 133, 4, 247]),
    ('Drake · Kanto', 1, 'Orange Crew Champion', array[149, 94, 3, 125, 95, 132]),
    ('Ash Ketchum · Johto', 2, 'Protagonist', array[25, 6, 143, 214, 156, 153]),
    ('Will · Johto', 2, 'Elite Four', array[178, 103, 80, 124, 203, 437]),
    ('Karen · Johto', 2, 'Elite Four', array[197, 229, 198, 45, 94, 430]),
    ('Harrison · Johto', 2, 'League Rival', array[257, 229, 208, 97, 352, 215]),
    ('Ash Ketchum · Hoenn', 3, 'Protagonist', array[25, 254, 277, 341, 362, 324]),
    ('May · Hoenn', 3, 'Coordinator / Main Companion', array[257, 3, 267, 471, 8, 446]),
    ('Brock · Hoenn', 3, 'Companion / Breeder', array[259, 205, 185, 271, 169, 438]),
    ('Steven Stone · Hoenn', 3, 'Champion', array[376, 306, 346, 348, 344, 227]),
    ('Sidney · Hoenn', 3, 'Elite Four', array[275, 332, 359, 342, 262, 319]),
    ('Phoebe · Hoenn', 3, 'Elite Four', array[356, 354, 302, 477, 609, 478]),
    ('Glacia · Hoenn', 3, 'Elite Four', array[362, 365, 478, 364, 460, 131]),
    ('Drake · Hoenn', 3, 'Elite Four', array[373, 330, 334, 230, 372, 691]),
    ('Morrison · Hoenn', 3, 'League Rival', array[375, 76, 203, 58, 260, 208]),
    ('Tyson · Hoenn', 3, 'League Rival', array[52, 376, 254, 232, 275, 297]),
    ('Ash Ketchum · Sinnoh', 4, 'Protagonist', array[25, 392, 389, 398, 418, 472]),
    ('Dawn · Sinnoh', 4, 'Coordinator / Main Companion', array[393, 428, 473, 468, 156, 417]),
    ('Brock · Sinnoh', 4, 'Companion / Breeder', array[453, 185, 113, 440, 208, 76]),
    ('Paul · Sinnoh', 4, 'Rival', array[389, 466, 217, 430, 452, 423]),
    ('Cynthia · Sinnoh', 4, 'Champion', array[445, 442, 350, 468, 448, 407]),
    ('Aaron · Sinnoh', 4, 'Elite Four', array[426, 416, 269, 267, 214, 212]),
    ('Bertha · Sinnoh', 4, 'Elite Four', array[450, 340, 76, 464, 185, 195]),
    ('Flint · Sinnoh', 4, 'Elite Four', array[392, 467, 136, 208, 428, 78]),
    ('Lucian · Sinnoh', 4, 'Elite Four', array[437, 122, 65, 203, 475, 196]),
    ('Tobias · Sinnoh', 4, 'League Rival', array[491, 381, 244, 243, 245, 150]),
    ('Ash Ketchum · Unova', 5, 'Protagonist', array[25, 553, 499, 495, 501, 521]),
    ('Iris · Unova', 5, 'Companion / Champion', array[612, 530, 149, 587, 443, 635]),
    ('Cilan · Unova', 5, 'Companion', array[511, 558, 618, 557, 512, 542]),
    ('Trip · Unova', 5, 'Rival', array[497, 534, 609, 593, 584, 521]),
    ('Alder · Unova', 5, 'Champion', array[637, 626, 621, 617, 589, 628]),
    ('Caitlin · Unova', 5, 'Elite Four', array[576, 579, 518, 561, 437, 475]),
    ('Ash Ketchum · Kalos', 6, 'Protagonist', array[25, 658, 663, 701, 706, 715]),
    ('Serena · Kalos', 6, 'Main Companion / Performer', array[655, 700, 674, 133, 685, 683]),
    ('Clemont · Kalos', 6, 'Companion', array[659, 405, 650, 81, 82, 695]),
    ('Bonnie · Kalos', 6, 'Companion', array[702, 718, 696, 698, 417, 587]),
    ('Alain · Kalos', 6, 'Rival / League Winner', array[6, 376, 625, 248, 461, 521]),
    ('Diantha · Kalos', 6, 'Champion', array[282, 711, 697, 699, 706, 701]),
    ('Malva · Kalos', 6, 'Elite Four', array[668, 663, 609, 324, 229, 323]),
    ('Siebold · Kalos', 6, 'Elite Four', array[693, 689, 121, 130, 131, 73]),
    ('Wikstrom · Kalos', 6, 'Elite Four', array[681, 212, 476, 707, 208, 448]),
    ('Drasna · Kalos', 6, 'Elite Four', array[691, 715, 334, 621, 697, 706]),
    ('Ash Ketchum · Alola', 7, 'Protagonist / Alola League Champion', array[25, 745, 727, 722, 809, 804]),
    ('Lillie · Alola', 7, 'Companion', array[37, 36, 764, 743, 801, 242]),
    ('Kiawe · Alola', 7, 'Companion / Island Trial Captain', array[776, 105, 6, 59, 136, 663]),
    ('Lana · Alola', 7, 'Companion / Trial Captain', array[730, 752, 131, 133, 222, 350]),
    ('Sophocles · Alola', 7, 'Companion / Trial Captain', array[777, 738, 737, 736, 466, 462]),
    ('Mallow · Alola', 7, 'Companion / Trial Captain', array[763, 492, 762, 761, 840, 754]),
    ('Gladion · Alola', 7, 'Rival', array[745, 773, 197, 571, 169, 461]),
    ('Hau · Alola', 7, 'Rival', array[724, 26, 128, 775, 715, 740]),
    ('Kukui · Alola', 7, 'Professor / Masked Royal', array[727, 745, 628, 143, 448, 3]),
    ('Hala · Alola', 7, 'Kahuna / Elite Four', array[740, 297, 68, 760, 62, 675]),
    ('Olivia · Alola', 7, 'Kahuna / Elite Four', array[745, 476, 526, 703, 369, 142]),
    ('Acerola · Alola', 7, 'Trial Captain / Elite Four', array[778, 770, 354, 426, 94, 302]),
    ('Kahili · Alola', 7, 'Elite Four', array[733, 630, 741, 227, 701, 430]),
    ('Molayne · Alola', 7, 'Elite Four', array[51, 462, 376, 707, 625, 227]),
    ('Lusamine · Alola', 7, 'Aether Foundation', array[36, 429, 350, 549, 760, 793]),
    ('Ash Ketchum · Galar', 8, 'Protagonist / Monarch', array[25, 448, 149, 94, 865, 882]),
    ('Leon · Galar', 8, 'Monarch / Champion', array[6, 887, 812, 866, 612, 815]),
    ('Goh · Galar', 8, 'Co-Protagonist', array[815, 818, 810, 330, 245, 894]),
    ('Hop · Galar', 8, 'Rival', array[812, 832, 823, 815, 871, 143]),
    ('Roy · Paldea', 9, 'Protagonist (Horizons)', array[911, 941, 940, 807, 448, 823]),
    ('Dot · Paldea', 9, 'Co-Protagonist (Horizons)', array[914, 958, 969, 960, 133, 922]),
    ('Friede · Paldea', 9, 'Rising Volt Tacklers Leader', array[25, 6, 376, 131, 143, 823]),
    ('Nemona · Paldea', 9, 'Rival / Champion', array[908, 923, 745, 706, 982, 968]),
    ('Rika · Paldea', 9, 'Elite Four', array[980, 51, 340, 323, 232, 423]),
    ('Poppy · Paldea', 9, 'Elite Four', array[959, 879, 437, 462, 823, 983]),
    ('Hassel · Paldea', 9, 'Elite Four', array[998, 715, 841, 842, 887, 1019]),
    ('Geeta · Paldea', 9, 'Top Champion', array[970, 983, 673, 976, 956, 713]),
    ('Amethio · Paldea', 9, 'Explorers', array[937, 823, 1006, 972, 625, 445])
), starters as (
  insert into public.teams (name, snapshot)
  select name, jsonb_build_object(
    'source', 'starter', 'generation', generation, 'role', trainer_role,
    -- v1 teamData with Smart formation, 90% avatar, stadium and shadows.
    'data', jsonb_build_array(1, name, (
      select jsonb_agg(jsonb_build_array(id) order by slot)
      from unnest(species) with ordinality as member(id, slot)
    ), 0, 0, 90, 1, true)
  )
  from rosters
  on conflict (lower(name)) where owner_id is null do nothing
  returning id
)
insert into public.team_ratings (team_id) select id from starters;
