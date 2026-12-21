export const avatarLimit = 5 * 1024 * 1024;
export const avatarSizes = { small: 128, medium: 512 } as const;

export function avatarCrop(
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  zoom: number,
) {
  if (
    !Number.isInteger(width) || !Number.isInteger(height) ||
    width < 1 || height < 1 || width > 10000 || height > 10000 ||
    !Number.isFinite(centerX) || !Number.isFinite(centerY) ||
    centerX < 0 || centerX > 1 || centerY < 0 || centerY > 1 ||
    !Number.isFinite(zoom) || zoom < 1 || zoom > 3
  ) throw Error("Invalid avatar crop.");
  const side = Math.max(1, Math.floor(Math.min(width, height) / zoom));
  return {
    left: Math.max(0, Math.min(width - side, Math.round(centerX * width - side / 2))),
    top: Math.max(0, Math.min(height - side, Math.round(centerY * height - side / 2))),
    width: side,
    height: side,
  };
}
