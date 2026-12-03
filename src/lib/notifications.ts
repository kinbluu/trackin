import { gooeyToast } from "goey-toast";

export function notifyLocalSave(persisted: boolean, title: string, failure = "Penyimpanan perangkat gagal") {
  if (persisted) gooeyToast.success(title);
  else gooeyToast.error(failure, {
    description: "Perubahan ada di sesi ini dan bisa hilang saat halaman dimuat ulang.",
  });
}
