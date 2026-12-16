import { requirePageStaff } from '@/lib/auth/guards';
import { PageHeader } from '@/components/admin/page-header';
import { ProductForm } from '@/components/admin/products/product-form';
import { loadProductFormOptions } from '../form-data';

export const metadata = { title: 'New product' };

export default async function NewProductPage() {
  await requirePageStaff('manage_products');
  const options = await loadProductFormOptions();
  return (
    <>
      <PageHeader title="New product" />
      <ProductForm options={options} initial={null} orderCount={0} />
    </>
  );
}
