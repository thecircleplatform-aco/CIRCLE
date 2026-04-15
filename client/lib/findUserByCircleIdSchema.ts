import * as yup from 'yup';

/** Public handle: literal "BG" + exactly 9 digits (e.g. BG443141936). */
export const circleUserIdSearchSchema = yup.object({
  circleId: yup
    .string()
    .required('Enter a User ID')
    .trim()
    .matches(
      /^BG\d{9}$/i,
      'Use format BG followed by 9 digits (example: BG443141936)'
    ),
});

export type CircleUserIdSearchValues = yup.InferType<typeof circleUserIdSearchSchema>;
