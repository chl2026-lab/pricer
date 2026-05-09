import './globals.css';

export const metadata = {
  title: 'PrisJæger — Sammenlign priser fra danske butikker',
  description: 'Find den laveste pris på elektronik, bolig og meget mere. Sammenlign priser fra hundredvis af danske butikker.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="da">
      <body>{children}</body>
    </html>
  );
}
