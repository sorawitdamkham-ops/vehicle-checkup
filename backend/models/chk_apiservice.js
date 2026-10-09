const Person = {
  async fetchByCode(personCode) {
    try {
      const response = await api.get(`${process.env.API_BASE_URL}`, {
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${process.env.API_TOKEN}`,
        },
        params: {
          "filter[PersonCode]": personCode,
          include: "workLocations",
        },
      });
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch person data: " + error.message);
    }
  },
};

module.exports = Person;
