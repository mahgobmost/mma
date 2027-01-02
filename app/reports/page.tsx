// `/reports` مكانش راوت: مجلد فيه `carrier` و`inventory` و`profit` بس، ففتحه بيرجّع ٤٠٤ — واللينك ده
// بيتكتب بالإيد في المحادثات وفي المفضلة. التقرير الرئيسي على `/report`، فالزيارة بتتحوّل عليه بدل ما
// تقع على صفحة مش موجودة.
import { redirect } from "next/navigation";

export default function ReportsIndex() {
  redirect("/report");
}
