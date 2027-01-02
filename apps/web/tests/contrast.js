/** Reads color roles out of compiled CSS and measures their WCAG contrast. */

export const readRoles = (css) =>
  Object.fromEntries(
    [...css.matchAll(/--ds-([a-z-]+): (\d+) (\d+) (\d+);/g)].map(
      ([, role, ...channels]) => [role, channels.map(Number)],
    ),
  );

function luminance(channels) {
  const [r, g, b] = channels.map((channel) => {
    const share = channel / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export default function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}
