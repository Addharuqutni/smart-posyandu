-- =============================================================
-- Migrasi 014 - Indeks performa kueri utama (go-live)
--
-- Mempercepat empat jalur baca yang sering diakses warga & petugas:
--   1. POST /wali/cari        : pencarian balita berdasarkan tanggal_lahir
--   2. GET  /balita           : daftar balita se-desa urut nama_lengkap
--   3. GET  /rekap & ekspor   : agregasi kunjungan bulanan se-desa
--   4. GET  /konten-publik    : konten aktif & disetujui di kanal warga
--
-- Idempoten: aman dijalankan berulang.
-- =============================================================

CREATE INDEX IF NOT EXISTS idx_balita_tanggal_lahir
    ON balita (tanggal_lahir)
    WHERE dihapus_pada IS NULL;

CREATE INDEX IF NOT EXISTS idx_balita_nama
    ON balita (nama_lengkap)
    WHERE dihapus_pada IS NULL;

CREATE INDEX IF NOT EXISTS idx_kunjungan_tanggal
    ON kunjungan (tanggal_kunjungan DESC)
    WHERE dihapus_pada IS NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'konten_publik' AND column_name = 'status_persetujuan'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_konten_publik_tayang
            ON konten_publik (urutan ASC, dibuat_pada DESC)
            WHERE dihapus_pada IS NULL AND aktif = TRUE AND status_persetujuan = 'disetujui';
    END IF;
END $$;
