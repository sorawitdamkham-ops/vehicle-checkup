<script>
export default {
  data() {
    return {
      years: [],
      selectedYear: "",
    };
  },
  methods: {
    generateYears() {
      const currentYear = new Date().getFullYear() + 543;
      for (let i = 0; i <= 0; i++) {
        this.years.push(currentYear - i);
      }
    },
    emitSelectedYear() {
      this.$emit("year-selected", this.selectedYear);
    },
  },
  created() {
    this.generateYears();
  },
};
</script>


<template>
  <div>
    <form @submit.prevent="handleSubmit">
      <select
        id="yearSelect"
        v-model="selectedYear"
        @change="emitSelectedYear"
        required
      >
        <option value="">--เลือกปี (พ.ศ.)--</option>
        <option v-for="year in years" :key="year" :value="year">
          {{ year }}
        </option>
      </select>
    </form>
  </div>
</template>

