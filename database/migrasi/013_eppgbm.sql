-- =============================================================
-- Migrasi 013 - Kolom e-PPGBM (KETENGER OKT/NOV 2026)
--
-- Menampung data yang selama ini dicatat di berkas e-PPGBM:
--   * LiLA (lingkar lengan atas) per pengukuran
--   * status BB/U, TB/U, BB/TB beserta z-skor ketiganya (z_* sudah ada)
--   * naik berat badan (T/N/B) per kunjungan
--   * KPSP, Kelas Ibu Balita, MBG per kunjungan
--
-- `status_gizi` lama (persen median) TIDAK dihapus: baris lama masih
-- memakainya. Baris baru memakai status_bb_u/status_tb_u/status_bb_tb.
-- Idempoten: aman dijalankan berulang.
-- =============================================================

ALTER TABLE pengukuran
  ADD COLUMN IF NOT EXISTS lingkar_lengan_atas_cm NUMERIC(4, 1),
  ADD COLUMN IF NOT EXISTS status_bb_u  TEXT,
  ADD COLUMN IF NOT EXISTS status_tb_u  TEXT,
  ADD COLUMN IF NOT EXISTS status_bb_tb TEXT,
  ADD COLUMN IF NOT EXISTS naik_berat_badan TEXT;

ALTER TABLE kunjungan
  ADD COLUMN IF NOT EXISTS kpsp TEXT,
  ADD COLUMN IF NOT EXISTS kelas_ibu_balita BOOLEAN,
  ADD COLUMN IF NOT EXISTS mbg BOOLEAN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_pengukuran_lila') THEN
    ALTER TABLE pengukuran ADD CONSTRAINT ck_pengukuran_lila CHECK (
      lingkar_lengan_atas_cm IS NULL
      OR lingkar_lengan_atas_cm BETWEEN 8 AND 30
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_pengukuran_status_bb_u') THEN
    ALTER TABLE pengukuran ADD CONSTRAINT ck_pengukuran_status_bb_u CHECK (
      status_bb_u IS NULL OR status_bb_u IN ('normal', 'kurang', 'sangat_kurang', 'risiko_lebih')
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_pengukuran_status_tb_u') THEN
    ALTER TABLE pengukuran ADD CONSTRAINT ck_pengukuran_status_tb_u CHECK (
      status_tb_u IS NULL OR status_tb_u IN ('normal', 'pendek', 'sangat_pendek')
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_pengukuran_status_bb_tb') THEN
    ALTER TABLE pengukuran ADD CONSTRAINT ck_pengukuran_status_bb_tb CHECK (
      status_bb_tb IS NULL OR status_bb_tb IN (
        'gizi_baik', 'gizi_kurang', 'gizi_buruk', 'gizi_lebih',
        'risiko_gizi_lebih', 'obesitas', 'outlier'
      )
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_pengukuran_naik_bb') THEN
    ALTER TABLE pengukuran ADD CONSTRAINT ck_pengukuran_naik_bb CHECK (
      naik_berat_badan IS NULL OR naik_berat_badan IN ('T', 'N', 'B')
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_kunjungan_kpsp') THEN
    ALTER TABLE kunjungan ADD CONSTRAINT ck_kunjungan_kpsp CHECK (
      kpsp IS NULL OR kpsp IN ('sesuai', 'meragukan', 'penyimpangan')
    );
  END IF;
END $$;
