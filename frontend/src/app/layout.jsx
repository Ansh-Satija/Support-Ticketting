import './globals.css';

export const metadata = {
  title: 'Support Ticketing',
  description: 'Support ticketing application',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
