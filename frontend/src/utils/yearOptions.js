import api from "@/services/api";

export async function getPlanYears() {
  const currentThaiYear = String(new Date().getFullYear() + 543);

  try {
    const res = await api.get("/plan/year");
    const dbYears = res.data.map((item) => String(item.year));

    return [...new Set([...dbYears, currentThaiYear])].sort(
      (a, b) => Number(a) - Number(b)
    );
  } catch (error) {
    console.error("Error fetching years:", error);
    return [currentThaiYear];
  }
}