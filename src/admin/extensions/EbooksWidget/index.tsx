import React, { useState, useEffect, useCallback } from 'react';
import {
  Widget,
  useFetchClient,
} from '@strapi/admin/strapi-admin';
import {
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Typography,
  Box,
  Button,
  Flex,
  Avatar,
} from '@strapi/design-system';

const PAGE_SIZE = 10;

interface Cover {
  id: number;
  url: string;
  name?: string;
}

interface Ebook {
  id: number;
  documentId: string;
  title: string;
  sku: string;
  cover?: Cover | { url: string } | null;
  publishedAt?: string | null;
}

interface ContentManagerResponse {
  results: Ebook[];
  pagination: {
    page: number;
    pageSize: number;
    pageCount: number;
    total: number;
  };
}

interface ApiResponse {
  data: Ebook[];
  meta: {
    pagination: {
      page: number;
      pageSize: number;
      pageCount: number;
      total: number;
    };
  };
}

const getCoverUrl = (cover: Ebook['cover'], baseUrl: string): string | null => {
  if (!cover) return null;
  const url = typeof cover === 'object' && 'url' in cover ? cover.url : null;
  if (!url) return null;
  return url.startsWith('http') ? url : `${baseUrl.replace(/\/$/, '')}${url}`;
};

const EbooksWidget = () => {
  const { get } = useFetchClient();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ApiResponse | null>(null);
  const [page, setPage] = useState(1);

  const fetchEbooks = useCallback(async (pageNum: number) => {
    setLoading(true);
    setError(null);
    try {
      // Usa o endpoint do content-manager que já aceita autenticação admin
      // status=published filtra apenas documentos publicados
      const res = await get<ContentManagerResponse>(
        `/content-manager/collection-types/api::ebook.ebook?page=${pageNum}&pageSize=${PAGE_SIZE}&sort=publishedAt:desc&status=published&populate[cover]=*`
      );
      // O content-manager retorna { results, pagination }
      setData({
        data: res.data.results || [],
        meta: {
          pagination: {
            page: res.data.pagination?.page || pageNum,
            pageSize: res.data.pagination?.pageSize || PAGE_SIZE,
            pageCount: res.data.pagination?.pageCount || 1,
            total: res.data.pagination?.total || 0,
          },
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar ebooks');
    } finally {
      setLoading(false);
    }
  }, [get]);

  useEffect(() => {
    fetchEbooks(page);
  }, [page, fetchEbooks]);

  if (loading && !data) {
    return <Widget.Loading />;
  }

  if (error) {
    return <Widget.Error>{error}</Widget.Error>;
  }

  if (!data || !data.data.length) {
    return <Widget.NoData>Nenhum ebook publicado.</Widget.NoData>;
  }

  const { pagination } = data.meta;
  const baseUrl = (typeof window !== 'undefined' && (window as unknown as { strapi?: { backendURL?: string } }).strapi?.backendURL) || '';

  return (
    <Box>
      <Table colCount={3} rowCount={data.data.length + 1}>
        <Thead>
          <Tr>
            <Th><Typography variant="sigma">Capa</Typography></Th>
            <Th><Typography variant="sigma">Nome</Typography></Th>
            <Th><Typography variant="sigma">SKU</Typography></Th>
          </Tr>
        </Thead>
        <Tbody>
          {data.data.map((ebook) => {
            const coverUrl = getCoverUrl(ebook.cover, baseUrl);
            return (
              <Tr key={ebook.documentId || ebook.id}>
                <Td>
                  {coverUrl ? (
                    <Avatar.Item
                      src={coverUrl}
                      alt={ebook.title}
                      fallback={ebook.title.slice(0, 2).toUpperCase()}
                    />
                  ) : (
                    <Box width="3rem" height="4rem" background="neutral200" borderRadius="4px" />
                  )}
                </Td>
                <Td>
                  <Typography variant="omega" fontWeight="bold">{ebook.title}</Typography>
                </Td>
                <Td>
                  <Typography variant="omega" textColor="neutral600">{ebook.sku}</Typography>
                </Td>
              </Tr>
            );
          })}
        </Tbody>
      </Table>
      {pagination.pageCount > 1 && (
        <Flex marginTop={3} justifyContent="space-between" alignItems="center">
          <Typography variant="pi" textColor="neutral600">
            Página {pagination.page} de {pagination.pageCount} ({pagination.total} ebooks)
          </Typography>
          <Flex gap={2}>
            <Button
              variant="tertiary"
              size="S"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="tertiary"
              size="S"
              disabled={pagination.page >= pagination.pageCount}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </Flex>
        </Flex>
      )}
    </Box>
  );
};

export default EbooksWidget;
