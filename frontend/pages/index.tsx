import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { 
  UsersIcon, 
  ShoppingBagIcon, 
  MegaphoneIcon, 
  ChartBarIcon,
  TrendingUpIcon,
  TrendingDownIcon
} from '@heroicons/react/24/outline';
import Layout from '@/components/Layout/Layout';
import { useQuery } from 'react-query';
import { analyticsAPI } from '@/lib/api';
import { DashboardAnalytics } from '@/types';
import DashboardChart from '@/components/Charts/DashboardChart';
import LoadingSpinner from '@/components/UI/LoadingSpinner';
import ErrorMessage from '@/components/UI/ErrorMessage';

const Dashboard: React.FC = () => {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [period, setPeriod] = useState('30d');

  const { data: analytics, isLoading, error } = useQuery<DashboardAnalytics>(
    ['dashboard', period],
    () => analyticsAPI.getDashboard({ period }).then(res => res.data.data),
    {
      refetchInterval: 30000,
    }
  );

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/auth/signin');
    }
  }, [status, router]);

  if (status === 'loading' || isLoading) {
    return (
      <Layout>
        <LoadingSpinner />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <ErrorMessage message="Failed to load dashboard data" />
      </Layout>
    );
  }

  if (!analytics) {
    return (
      <Layout>
        <ErrorMessage message="No data available" />
      </Layout>
    );
  }

  const stats = [
    {
      name: 'Total Customers',
      value: analytics.overview.totalCustomers.toLocaleString(),
      change: analytics.overview.recentCustomers,
      changeType: 'positive',
      icon: UsersIcon,
    },
    {
      name: 'Total Orders',
      value: analytics.overview.totalOrders.toLocaleString(),
      change: analytics.overview.recentOrders,
      changeType: 'positive',
      icon: ShoppingBagIcon,
    },
    {
      name: 'Active Campaigns',
      value: analytics.overview.totalCampaigns.toLocaleString(),
      change: analytics.overview.recentCampaigns,
      changeType: 'positive',
      icon: MegaphoneIcon,
    },
    {
      name: 'Total Revenue',
      value: `₹${analytics.revenue.total}`,
      change: parseFloat(analytics.revenue.averageOrderValue),
      changeType: 'positive',
      icon: ChartBarIcon,
    },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Welcome back, {session?.user?.name}!
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Here's what's happening with your CRM today.
            </p>
          </div>
          <div className="flex items-center gap-x-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="form-input text-sm"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="1y">Last year</option>
            </select>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.name}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className="card"
            >
              <div className="card-body">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <stat.icon className="h-8 w-8 text-primary-600 dark:text-primary-400" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">
                        {stat.name}
                      </dt>
                      <dd className="flex items-baseline">
                        <div className="text-2xl font-semibold text-gray-900 dark:text-white">
                          {stat.value}
                        </div>
                        <div className="ml-2 flex items-baseline text-sm font-semibold">
                          {stat.changeType === 'positive' ? (
                            <TrendingUpIcon className="h-4 w-4 text-green-500" />
                          ) : (
                            <TrendingDownIcon className="h-4 w-4 text-red-500" />
                          )}
                          <span className={`ml-1 ${
                            stat.changeType === 'positive' ? 'text-green-600' : 'text-red-600'
                          }`}>
                            +{stat.change}
                          </span>
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Revenue Trend */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="card"
          >
            <div className="card-header">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                Revenue Trend
              </h3>
            </div>
            <div className="card-body">
              <DashboardChart
                data={Object.entries(analytics.revenue.dailyTrend).map(([date, value]) => ({
                  date,
                  value,
                }))}
                type="line"
                height={300}
              />
            </div>
          </motion.div>

          {/* Campaign Performance */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="card"
          >
            <div className="card-header">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                Campaign Performance
              </h3>
            </div>
            <div className="card-body">
              <div className="space-y-4">
                {analytics.campaigns.slice(0, 5).map((campaign) => (
                  <div key={campaign.id} className="flex items-center justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {campaign.name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {campaign.total_sent} sent • {campaign.delivered} delivered
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {campaign.delivery_rate}%
                      </p>
                      <div className="w-16 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-primary-600 h-2 rounded-full"
                          style={{ width: `${campaign.delivery_rate}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Top Customers */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="card"
        >
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              Top Customers by Revenue
            </h3>
          </div>
          <div className="card-body">
            <div className="overflow-hidden">
              <table className="table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Email</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {analytics.topCustomers.map((customer) => (
                    <tr key={customer.customer_id}>
                      <td className="font-medium text-gray-900 dark:text-white">
                        {customer.customer.name}
                      </td>
                      <td className="text-gray-500 dark:text-gray-400">
                        {customer.customer.email}
                      </td>
                      <td className="font-medium text-gray-900 dark:text-white">
                        ₹{customer.total_revenue.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
};

export default Dashboard;
