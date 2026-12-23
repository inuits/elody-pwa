import { beforeEach, describe, expect, it, vi } from "vitest";
import useTenant from "../useTenant";

vi.mock("vue-router", () => ({ useRouter: () => ({}) }));

const tenant = (uuid: string, code: string) => ({
  __typename: "Tenant",
  uuid,
  intialValues: { label: `Label ${code}`, code },
});
const apolloClient = { query: vi.fn(), cache: { reset: vi.fn() } };
const withTenants = (...results: object[]) =>
  apolloClient.query.mockResolvedValue({ data: { Tenants: { results } } });
const setup = (features: object = {}) =>
  useTenant(apolloClient as any, {
    features: { hasTenantSelect: true, hideSuperTenant: false, ...features },
  });

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  const { tenants, selectedTenant } = setup();
  tenants.value = "no-tenants";
  selectedTenant.value = undefined;
});

describe("useTenant - choosing the tenant on start", () => {
  it("takes the first tenant in a new session", async () => {
    withTenants(tenant("t1", "ghent"), tenant("t2", "antwerp"));
    const { initTenants, selectedTenant } = setup();

    await initTenants();

    expect(selectedTenant.value).toBe("t1");
    expect(sessionStorage.getItem("active_tenant_id")).toBe("t1");
  });

  it("keeps the tenant of the session", async () => {
    sessionStorage.setItem("active_tenant_id", "t2");
    withTenants(tenant("t1", "ghent"), tenant("t2", "antwerp"));
    const { initTenants, selectedTenant, selectedTenantName } = setup();

    await initTenants();

    expect(selectedTenant.value).toBe("t2");
    expect(selectedTenantName.value).toBe("Label antwerp");
  });

  it("lets the tenant in the url win over the one of the session", async () => {
    sessionStorage.setItem("active_tenant_id", "t1");
    withTenants(tenant("t1", "ghent"), tenant("t2", "antwerp"));
    const { initTenants, selectedTenant } = setup();

    await initTenants({ tenant: "antwerp" });

    expect(selectedTenant.value).toBe("t2");
  });

  it("does not keep a tenant this user has no access to", async () => {
    sessionStorage.setItem("active_tenant_id", "tenant-of-previous-user");
    withTenants(tenant("t1", "ghent"));
    const { initTenants, selectedTenant } = setup();

    await initTenants({ tenant: "unknown" });

    expect(selectedTenant.value).toBe("t1");
    expect(sessionStorage.getItem("active_tenant_id")).toBe("t1");
  });

  it("selects nothing when the user has no tenants", async () => {
    withTenants();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { initTenants, selectedTenant } = setup();

    await initTenants();

    expect(selectedTenant.value).toBeUndefined();
  });

  it("asks for no tenants when the client has no tenant selection", async () => {
    const { initTenants, tenantsLoaded } = setup({ hasTenantSelect: false });

    await initTenants();

    expect(apolloClient.query).not.toHaveBeenCalled();
    expect(tenantsLoaded.value).toBe("no-switcher");
  });
});

describe("useTenant - super tenant", () => {
  it.each([
    [true, ["ghent"]],
    [false, ["super", "ghent"]],
  ])("with hideSuperTenant %s offers %j", async (hideSuperTenant, codes) => {
    withTenants(tenant("tenant:super", "super"), tenant("t1", "ghent"));
    const { getTenants, tenantsAsDropdownOptions } = setup({ hideSuperTenant });

    await getTenants();

    expect(tenantsAsDropdownOptions.value.map(({ label }) => label)).toEqual(
      codes.map((code) => `Label ${code}`),
    );
  });
});
