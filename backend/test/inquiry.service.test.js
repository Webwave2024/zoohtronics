import test from "node:test";
import assert from "node:assert/strict";
import process from "node:process";

process.env.DATABASE_URL ||= "postgresql://test:test@localhost:5432/inquiry_test?schema=public";
const [{ createInquiryService }, { inquiryRequest }, { default: AppError }] = await Promise.all([
  import("../src/services/inquiry.service.js"),
  import("../src/validation/schemas.js"),
  import("../src/utils/app-error.js"),
]);

function createDatabaseHarness() {
  const records = new Map();
  let sequence = 0;

  const supportInquiry = {
    async create({ data, select }) {
      sequence += 1;
      const record = {
        id: `inquiry_${sequence}`,
        status: "NEW",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        ...data,
      };
      records.set(record.id, record);
      return Object.fromEntries(Object.keys(select).map((key) => [key, record[key]]));
    },
    async findMany({ where, skip, take }) {
      let items = [...records.values()];
      if (where.status) items = items.filter((item) => item.status === where.status);
      if (where.OR) {
        const search = where.OR[0].name.contains.toLowerCase();
        items = items.filter((item) =>
          item.name.toLowerCase().includes(search)
          || item.email.toLowerCase().includes(search)
          || item.subject.toLowerCase().includes(search),
        );
      }
      return items.slice(skip, skip + take).map((item) => ({ ...item }));
    },
    async count({ where }) {
      let items = [...records.values()];
      if (where.status) items = items.filter((item) => item.status === where.status);
      return items.length;
    },
    async findUnique({ where }) {
      return records.get(where.id) ? { ...records.get(where.id) } : null;
    },
    async updateMany({ where, data }) {
      const record = records.get(where.id);
      if (!record) return { count: 0 };
      Object.assign(record, data, { updatedAt: new Date("2026-01-02T00:00:00.000Z") });
      return { count: 1 };
    },
  };

  return {
    database: {
      supportInquiry,
      user: {
        async findFirst() {
          return { id: "admin_1" };
        },
      },
      async $transaction(queries) {
        return Promise.all(queries);
      },
    },
    records,
  };
}

test("request validation trims fields and accepts optional phone", () => {
  const result = inquiryRequest.safeParse({
    body: {
      name: "  Priya Shah  ",
      email: "  PRIYA@example.com  ",
      subject: "  Product question  ",
      message: "  Can you share warranty details?  ",
      website: "",
    },
    params: {},
    query: {},
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data.body, {
    name: "Priya Shah",
    email: "PRIYA@example.com",
    subject: "Product question",
    message: "Can you share warranty details?",
    website: "",
  });
});

test("request validation rejects empty, malformed, and over-limit values", () => {
  const invalidBodies = [
    { name: " ", email: "test@example.com", subject: "Help", message: "This is long enough" },
    { name: "Test", email: "not-an-email", subject: "Help", message: "This is long enough" },
    { name: "Test", email: "test@example.com", subject: "Hi", message: "This is long enough" },
    { name: "Test", email: "test@example.com", subject: "Help", message: "Too short" },
    { name: "Test", email: "test@example.com", phone: "x".repeat(31), subject: "Help", message: "This is long enough" },
    { name: "Test", email: "test@example.com", subject: "Help", message: "This is long enough", website: "x".repeat(201) },
    { name: "x".repeat(101), email: "test@example.com", subject: "Help", message: "This is long enough" },
    { name: "Test", email: "test@example.com", subject: "Help", message: "x".repeat(5001) },
  ];

  for (const body of invalidBodies) {
    assert.equal(inquiryRequest.safeParse({ body, params: {}, query: {} }).success, false);
  }
});

test("createInquiry stores every submitted field and lowercases email", async () => {
  const { database, records } = createDatabaseHarness();
  const service = createInquiryService({ database });

  const result = await service.createInquiry({
    name: "Priya Shah",
    email: "PRIYA@example.com",
    phone: "+91 98765 43210",
    subject: "Laptop warranty",
    message: "Please share the warranty details for this laptop.",
  });

  assert.equal(result.id, "inquiry_1");
  assert.equal(result.status, "NEW");
  assert.deepEqual(records.get(result.id), {
    id: "inquiry_1",
    status: "NEW",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Priya Shah",
    email: "priya@example.com",
    phone: "+91 98765 43210",
    subject: "Laptop warranty",
    message: "Please share the warranty details for this laptop.",
  });
});

test("createInquiry rejects honeypot submissions without storing them", async () => {
  const { database, records } = createDatabaseHarness();
  const service = createInquiryService({ database });

  await assert.rejects(
    service.createInquiry({
      name: "Bot",
      email: "bot@example.com",
      subject: "Spam",
      message: "Automated spam message",
      website: "https://spam.example",
    }),
    (error) => error instanceof AppError && error.statusCode === 400,
  );
  assert.equal(records.size, 0);
});

test("admin list and full detail expose stored inquiry data", async () => {
  const { database } = createDatabaseHarness();
  const service = createInquiryService({ database });
  const created = await service.createInquiry({
    name: "Priya Shah",
    email: "PRIYA@example.com",
    phone: "+91 98765 43210",
    subject: "Laptop warranty",
    message: "Please share the warranty details for this laptop.",
  });

  const listed = await service.listInquiries({ page: 1, pageSize: 20 });
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0].name, "Priya Shah");
  assert.equal(listed.items[0].email, "priya@example.com");
  assert.equal(listed.items[0].phone, "+91 98765 43210");
  assert.equal(listed.items[0].subject, "Laptop warranty");

  const fullInquiry = await service.getInquiry(created.id);
  assert.equal(fullInquiry.message, "Please share the warranty details for this laptop.");
  assert.equal(fullInquiry.phone, "+91 98765 43210");
});
