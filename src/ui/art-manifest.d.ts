// Список картинок public/art/ — собирает плагин scripts/artPlugin.ts (этап 10Б.1).
declare module 'virtual:art-manifest' {
  /** p — путь от public/art/ («pieces/nut_red.png»), b — размер в байтах. */
  const files: { p: string; b: number }[];
  export default files;
}
