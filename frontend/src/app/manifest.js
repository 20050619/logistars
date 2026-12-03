export default function manifest() {
  return {
    name: '山岸ロジスターズ データマネジメントシステム',
    short_name: '山岸ロジスターズ',
    description: '山岸ロジスターズ 野球チームデータ分析・管理システム',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b1c3a',
    theme_color: '#0b1c3a',
    icons: [
      {
        src: '/logo.jpg',
        sizes: '200x200',
        type: 'image/jpeg',
      },
    ],
  };
}