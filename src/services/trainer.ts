export const hairstyles = ["Short", "Spiky", "Bob", "Long", "Curls"] as const;
export const shirts = ["Jacket", "T-shirt", "Hoodie", "Jersey"] as const;
export const shoeThemes = [
  { name: "Cherry", shoes: "#e53348", sole: "#fff7e5" },
  { name: "Ocean", shoes: "#1268bc", sole: "#76f4e0" },
  { name: "Volt", shoes: "#30344a", sole: "#e6fb45" },
  { name: "Grape", shoes: "#763dcf", sole: "#ffacd3" },
  { name: "Classic", shoes: "#f5f3ec", sole: "#374354" },
];

export interface Trainer {
  hat: boolean;
  hairstyle: typeof hairstyles[number];
  shirt: typeof shirts[number];
  cap: string;
  hair: string;
  skin: string;
  top: string;
  trim: string;
  pants: string;
  shoes: string;
  sole: string;
}

export const starter: Trainer = {
  hat: true, hairstyle: "Short", shirt: "Jacket", cap: "#e53951", hair: "#49354a",
  skin: "#f5ba83", top: "#167fc3", trim: "#fff4df", pants: "#394468",
  shoes: shoeThemes[0].shoes, sole: shoeThemes[0].sole,
};

export function isTrainer(value: unknown): value is Trainer {
  if (!value || typeof value !== "object") return false;
  const t = value as Trainer;
  return Object.keys(t).length === Object.keys(starter).length &&
    typeof t.hat === "boolean" && hairstyles.includes(t.hairstyle) && shirts.includes(t.shirt) &&
    [t.cap, t.hair, t.skin, t.top, t.trim, t.pants, t.shoes, t.sole].every(
      color => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color));
}

// The portrait, preview and PNG use the same 56 x 96 pixel grid as trainer.svg.
export function trainerLayers(t: Trainer) {
  const layers: { fill: string; d: string }[] = [];
  const paint = (fill: string, d: string) => layers.push({ fill, d });
  const ink = "#202338", shade = "#10153750", light = "#ffffff55";
  const long = t.hairstyle === "Long";
  const bob = t.hairstyle === "Bob";
  const curls = t.hairstyle === "Curls";

  // Hair behind the shoulders.
  if (long || bob) {
    const end = long ? 49 : 33;
    paint(ink, `M14 17H42V27H44V${end}H12V27H14Z`);
    paint(t.hair, `M16 17H40V29H42V${end - 2}H14V29H16Z`);
    paint(shade, `M18 21H38V${end - 2}H18Z`);
  }

  // Trousers and high-top sneakers.
  paint(ink, "M18 55H38V63H40V73H41V84H30V74H29V68H27V74H26V84H15V73H16V63H18Z");
  paint(t.pants, "M20 57H36V65H38V75H39V82H32V72H31V66H25V72H24V82H17V75H18V65H20Z");
  paint(shade, "M20 57H36V63H31V66H25V62H20ZM35 65H38V75H39V80H36V73H35Z");
  paint(light, "M20 64H22V70H20ZM18 73H21V78H18ZM33 72H36V74H33Z");
  paint(ink, "M15 80H25V88H24V91H10V86H13V84H15ZM31 80H41V84H43V86H46V91H32V88H31Z");
  paint(t.shoes, "M17 82H23V88H12V87H15V85H17ZM33 82H39V85H41V87H44V88H33Z");
  paint(t.sole, "M12 87H23V89H12ZM33 87H44V89H33ZM17 83H21V85H17ZM35 83H39V85H35Z");

  // Sleeves, cuffs and hands.
  paint(ink, "M20 30H36V32H41V35H44V41H46V51H45V54H47V60H45V62H40V60H38V51H18V60H16V62H11V60H9V54H11V51H10V41H12V35H15V32H20Z");
  paint(t.skin, "M13 43H17V55H16V59H11V55H13ZM39 43H43V55H45V59H40V55H39Z");
  paint(shade, "M13 44H17V49H13ZM39 44H43V49H39ZM11 58H16V60H11ZM40 58H45V60H40Z");
  const shortSleeve = t.shirt === "T-shirt" || t.shirt === "Jersey";
  const cuff = shortSleeve ? 44 : 53;
  paint(t.top, `M17 34H39V37H42V42H44V${cuff}H40V43H16V${cuff}H12V42H14V37H17Z`);
  paint(t.trim, `M12 ${cuff - 3}H17V${cuff}H12ZM39 ${cuff - 3}H44V${cuff}H39Z`);
  paint(light, "M14 37H17V42H14Z");
  paint(shade, "M40 37H42V42H44V46H40Z");
  paint(ink, "M18 38H38V54H39V60H17V54H18Z");
  paint(t.top, "M20 32H36V55H37V58H19V55H20Z");
  paint(shade, "M33 36H36V55H37V58H19V55H33Z");
  paint(light, "M20 38H22V49H20Z");
  paint(t.skin, "M24 29H32V36H24Z");
  if (t.shirt === "Jacket") {
    paint(t.trim, "M21 32H24V35H32V32H35V37H32V40H30V58H26V40H24V37H21ZM21 46H24V49H21ZM32 46H35V49H32Z");
    paint(ink, "M27 39H29V58H27Z");
  } else if (t.shirt === "Hoodie") {
    paint(t.trim, "M17 31H23V34H26V36H30V34H33V31H39V36H35V39H33V45H31V39H25V45H23V39H21V36H17Z");
    paint(shade, "M23 48H33V50H35V54H21V50H23Z");
  } else {
    paint(t.trim, "M21 32H24V35H32V32H35V37H32V39H24V37H21Z");
    if (t.shirt === "Jersey") {
      paint(t.trim, "M24 42H32V46H30V49H28V53H25V48H27V45H24ZM16 35H20V38H16ZM36 35H40V38H36Z");
    } else paint(t.trim, "M30 42H34V46H30Z");
  }

  // Head and face.
  paint(ink, "M17 12H39V20H42V26H39V28H36V31H33V33H23V31H20V28H17V26H14V20H17Z");
  paint(t.skin, "M19 15H37V22H40V24H37V27H34V29H32V31H24V29H22V27H19V24H16V22H19Z");
  paint(shade, "M19 16H37V21H35V26H33V28H30V30H32V29H34V27H37V22H40V24H37V18H19Z");
  paint(ink, "M22 21H25V26H22ZM31 21H34V26H31ZM26 28H30V29H26Z");
  paint("#fff", "M22 21H23V23H22ZM31 21H32V23H31Z");
  paint("#ef535044", "M20 26H24V28H20ZM32 26H36V28H32Z");

  // Hairline and side locks stay visible with a cap.
  paint(ink, "M14 12H16V8H20V6H24V4H33V6H38V9H41V13H42V21H38V24H36V19H20V24H18V21H14Z");
  paint(t.hair, "M16 13H18V10H22V8H26V6H32V8H36V11H39V14H40V19H38V21H36V17H20V21H18V19H16Z");
  if (t.hairstyle === "Spiky") {
    paint(ink, "M12 7H18V10H21V4H25V8H33V3H37V10H44V14H41V18H34V20H30V22H27V18H24V20H21V15H14V12H12Z");
    paint(t.hair, "M14 9H17V12H23V8H35V6H36V12H42V13H39V16H32V18H29V20H28V16H23V18H22V14H16V12H14Z");
  } else if (curls) {
    paint(ink, "M11 14H13V9H17V6H23V4H33V6H39V9H43V14H45V20H42V25H37V19H32V21H26V19H21V21H19V25H14V20H11Z");
    paint(t.hair, "M13 15H15V11H19V8H25V6H31V8H37V11H41V15H43V19H40V23H38V17H30V19H28V17H19V19H17V23H16V18H13Z");
    paint(light, "M16 13H19V15H16ZM22 9H26V11H22ZM33 13H36V15H33Z");
  } else if (long || bob) {
    const end = long ? 40 : 29;
    paint(t.hair, `M15 15H20V${end}H17V${end - 3}H15ZM36 15H41V${end - 3}H39V${end}H36Z`);
    paint(light, `M16 19H18V${end - 5}H16ZM37 18H39V${end - 4}H37Z`);
    paint(t.hair, bob ? "M20 15H36V20H30V18H28V20H20Z" : "M20 15H31V17H26V19H23V21H20Z");
  } else {
    paint(t.hair, "M17 16H25V20H22V23H19V27H14V25H17ZM34 16H39V25H42V27H37V23H34Z");
  }
  paint(light, "M19 12H22V10H28V12H23V14H19Z");
  if (t.hat) {
    paint(ink, "M14 16V10H17V7H21V5H25V3H33V5H38V8H41V14H46V17H43V18H16V16Z");
    paint(t.cap, "M16 15V11H19V9H23V7H35V9H38V11H39V14H44V16H19V15Z");
    paint(shade, "M34 7H36V9H38V11H39V14H23V16H19V14H34Z");
    paint("#fff", "M26 9H32V13H26Z");
    paint(light, "M19 11H22V9H25V11H23V13H19Z");
  }
  return layers;
}
