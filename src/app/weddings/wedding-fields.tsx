export type WeddingFieldValues = {
  title: string;
  brideName: string;
  groomName: string;
  primaryDate: string;
};

export function WeddingFields({ values }: { values?: WeddingFieldValues }) {
  return (
    <>
      <label className="form-field">
        <span>Wedding name <span aria-hidden="true" className="text-teal">*</span></span>
        <input name="title" required minLength={2} maxLength={150} defaultValue={values?.title} placeholder="e.g., Aarav & Priya’s Wedding" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="form-field">
          <span>Bride’s name <span aria-hidden="true" className="text-teal">*</span></span>
          <input name="brideName" required maxLength={120} defaultValue={values?.brideName} placeholder="e.g., Priya Kapoor" />
        </label>
        <label className="form-field">
          <span>Groom’s name <span aria-hidden="true" className="text-teal">*</span></span>
          <input name="groomName" required maxLength={120} defaultValue={values?.groomName} placeholder="e.g., Aarav Mehta" />
        </label>
      </div>
      <div className="space-y-1.5">
        <label className="form-field">
          <span>Wedding date <span aria-hidden="true" className="text-teal">*</span></span>
          <input name="primaryDate" type="date" required defaultValue={values?.primaryDate} aria-describedby="wedding-date-help" />
        </label>
        <p id="wedding-date-help" className="text-xs text-muted">Uses India Standard Time (IST)</p>
      </div>
    </>
  );
}
