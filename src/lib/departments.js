export const DEPARTMENTS = [
  { value: "arts", label: "Arts" },
  { value: "science", label: "Science" },
  { value: "commercial", label: "Commercial" },
];

export const departmentLabel = (value) =>
  DEPARTMENTS.find((d) => d.value === value)?.label || "";