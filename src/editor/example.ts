export const EXAMPLE_TITLE = "Quiet Orbit";

// An original raster print used as the studio's editable first-run example.
export function quietOrbit(ctx: CanvasRenderingContext2D) {
  const cream = "#f2efe4",
    ink = "#212b28",
    green = "#b8ce78",
    gray = "#6b7566";
  const pi = Math.PI;
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, 1200, 900);

  let seed = 4129;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 39000; i++) {
    ctx.fillStyle = i % 3 === 0 ? "#ffffff54" : "#82796218";
    ctx.fillRect(
      random() * 1200,
      random() * 900,
      0.65 + random() * 1.2,
      0.65 + random(),
    );
  }

  ctx.strokeStyle = "#bcbeb0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(69, 117);
  ctx.lineTo(1131, 117);
  ctx.moveTo(69, 785);
  ctx.lineTo(1131, 785);
  ctx.stroke();

  function label(
    value: string,
    x: number,
    y: number,
    align: CanvasTextAlign = "left",
    color = gray,
    size = 14,
  ) {
    ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  label("C E L E S T I A L   S T U D I E S", 70, 90, "left", ink, 15);
  label("P L A T E   0 1  /  0 3", 1130, 90, "right");
  label("O B S E R V A T I O N   0 1", 70, 822);
  label("T H E   S P A C E   B E T W E E N", 1130, 822, "right");
  label("FIG. 01", 70, 737, "left", ink);
  label("An object in quiet motion.", 70, 761, "left", gray, 12);

  const center = { x: 747, y: 457 },
    radius = 187;
  for (const [rx, ry, alpha] of [
    [342, 213, 0.4],
    [302, 180, 0.63],
    [259, 148, 0.42],
    [224, 121, 0.3],
  ]) {
    ctx.strokeStyle = `rgba(94,113,77,${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rx, ry, -0.32, 0, pi * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = "#6f7f5c60";
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.arc(center.x, center.y, 265, -1.46, 1.51);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = green;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, 345, 217, -0.32, -1.28, 0.73);
  ctx.stroke();

  const planet = ctx.createImageData(radius * 2, radius * 2);
  for (let y = 0; y < radius * 2; y++) {
    for (let x = 0; x < radius * 2; x++) {
      const u = (x - radius + 0.5) / radius,
        v = (y - radius + 0.5) / radius;
      const depth = 1 - u * u - v * v;
      if (depth < 0) continue;
      const z = Math.sqrt(depth);
      const shade = Math.max(0, -0.61 * u - 0.5 * v + 0.55 * z);
      const band = Math.sin(
        15 * (v - u * 0.38) + 4 * z + 1.5 * Math.sin(u * 5 + v * 5),
      );
      const noise = (random() - 0.5) * 29;
      const brightness = 13 + shade * 47 + band * shade * 14 + noise;
      const offset = (y * radius * 2 + x) * 4;
      planet.data[offset] = brightness * 0.82;
      planet.data[offset + 1] = brightness + 12;
      planet.data[offset + 2] = brightness * 0.91 + 7;
      planet.data[offset + 3] = Math.min(255, depth * radius * 119);
    }
  }
  const texture = document.createElement("canvas");
  texture.width = texture.height = radius * 2;
  texture.getContext("2d")?.putImageData(planet, 0, 0);
  ctx.drawImage(texture, center.x - radius, center.y - radius);
  ctx.strokeStyle = "#d4e19e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, 302, 180, -0.32, 0.12, pi - 0.26);
  ctx.stroke();

  for (const [x, y, r, color] of [
    [978, 298, 21, green],
    [527, 626, 7, ink],
    [977, 587, 10, cream],
    [643, 265, 4, green],
    [1070, 452, 5, ink],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, pi * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (color === cream) {
      ctx.strokeStyle = gray;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function cross(x: number, y: number, extent: number) {
    ctx.strokeStyle = gray;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - extent, y);
    ctx.lineTo(x + extent, y);
    ctx.moveTo(x, y - extent);
    ctx.lineTo(x, y + extent);
    ctx.stroke();
  }

  cross(1020, 219, 7);
  cross(1096, 664, 13);
  cross(528, 227, 9);
  cross(624, 690, 5);

  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = "normal 126px Georgia, serif";
  ctx.fillText("Quiet", 64, 339);
  ctx.font = "italic 133px Georgia, serif";
  ctx.fillText("Orbit", 66, 460);
  ctx.fillStyle = green;
  ctx.fillRect(75, 500, 50, 5);
  label("A STUDY IN LIGHT", 73, 546, "left", ink, 17);
  label("AND DISTANCE", 73, 570, "left", ink, 17);
}
