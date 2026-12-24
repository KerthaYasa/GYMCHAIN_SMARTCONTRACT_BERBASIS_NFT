// Kerangka halaman dalam (setelah login): navigasi, pita judul berwarna, isi, dan kaki halaman.
// Pemakaian:  <PageLayout title="Judul" subtitle="Penjelasan singkat" actions={<tombol/>}> ...isi... </PageLayout>
// Tanpa title -> hanya navigasi dan isi (dipakai saat halaman masih memuat).
import Footer from "./Footer";
import Navbar from "./Navbar";

export default function PageLayout({ title, subtitle, actions, children }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar />
      {title && (
        <div className="bg-band">
          <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 pb-24 pt-10 sm:px-6">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">{title}</h1>
              {subtitle && <p className="mt-2 max-w-2xl text-white/75">{subtitle}</p>}
            </div>
            {actions}
          </div>
        </div>
      )}
      <main className={`mx-auto w-full max-w-7xl flex-1 px-4 pb-14 sm:px-6 ${title ? "-mt-16" : "pt-8"}`}>{children}</main>
      <Footer />
    </div>
  );
}
