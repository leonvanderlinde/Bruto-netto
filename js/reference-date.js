const FIRST_SUPPORTED_REFERENCE_DATE = "2027-01-01";

export function getDefaultReferenceDate(today) {
  return today < FIRST_SUPPORTED_REFERENCE_DATE ? FIRST_SUPPORTED_REFERENCE_DATE : today;
}
