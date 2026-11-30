import * as React from 'react';
// import SwipeableViews from 'react-swipeable-views';
import { ThemeProvider, createTheme, useTheme } from '@mui/material/styles';
import AppBar from '@mui/material/AppBar';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import TableAbsensi from './TableAbsensi';
import TableAbsenMentah from './AbsenMentah';
import RekapAbsen from './RekapAbsenHR';
import RekapAbsenHR from './RekapAbsenHR';
import HistoryKetidaksesuaianSPL from './HistoryKetidakSesuaianSPL';
import LogAbsenInOut from './LogAbsenInOut';


interface TabPanelProps {
    children?: React.ReactNode;
    dir?: string;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;

    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`full-width-tabpanel-${index}`}
            aria-labelledby={`full-width-tab-${index}`}
            {...other}
            className=""
        >
            {value === index && (
                <Box sx={{ p: 0 }}>
                    <Typography>{children}</Typography>
                </Box>
            )}
        </div>
    );
}

function a11yProps(index: number) {
    return {
        id: `full-width-tab-${index}`,
        'aria-controls': `full-width-tabpanel-${index}`,
    };
}

export default function TabAbsenHR() {
    const theme = createTheme({
        palette: {
            primary: {
                light: '#ffffff',
                main: '#ffffff',
                dark: '#002884',
                contrastText: '#fff',
            },
            secondary: {
                light: '#0065DE',
                main: '#f44336',
                dark: '#ba000d',
                contrastText: '#000',
            },
        },
    });
    const [value, setValue] = React.useState(0);

    const handleChange = (event: React.SyntheticEvent, newValue: number) => {
        setValue(newValue);
    };

    const handleChangeIndex = (index: number) => {
        setValue(index);
    };
    const commonStyles = {
        bgcolor: 'background.paper',
        borderColor: 'text.primary',
        width: 'w-full',
        borderTopRightRadius: '12px',
        borderTopLeftRadius: '12px',
    };
    function convertDatetimeToDate(datetime: any) {
        const dateObject = new Date(datetime);
        const day = dateObject.getDate().toString().padStart(2, '0'); // Ensure two-digit day
        const month = (dateObject.getMonth() + 1).toString().padStart(2, '0'); // Adjust for zero-based month
        const year = dateObject.getFullYear();
        const hours = dateObject.getHours().toString().padStart(2, '0');
        const minutes = dateObject.getMinutes().toString().padStart(2, '0');

        return `${year}/${month}/${day} `; // Example format (YYYY-MM-DD)
    }

    const tanggal = convertDatetimeToDate(new Date());

    return (
        <>
            <Box
                sx={{
                    ...commonStyles,
                    '& .MuiPaper-root': {
                        borderTopRightRadius: '12px',
                        borderTopLeftRadius: '12px',
                        background: '#D8EAFF',
                        boxShadow: 0,
                    },
                    '& .MuiBox-root': {
                        borderTopRightRadius: '12px',
                        borderTopLeftRadius: '12px',
                        background: '#D8EAFF',
                        boxShadow: 0,
                    },
                    '& .MuiTabs-root': {
                        borderTopRightRadius: '12px',
                        borderTopLeftRadius: '12px',
                    },
                    '& .MuiTabs-flexcontainer': {
                        borderTopRightRadius: '12px',
                        borderTopLeftRadius: '12px',
                    },
                    '& fieldset': {
                        borderRadius: '12px',
                    },
                }}
            >
                <AppBar position="static" className="">
                    <ThemeProvider theme={theme}>
                        <Tabs
                            value={value}
                            onChange={handleChange}
                            indicatorColor="primary"
                            TabIndicatorProps={{
                                style: {
                                    backgroundColor: '#00499F',
                                    height: '4px',
                                },
                            }}
                            textColor="inherit"
                            variant="standard"
                            aria-label="full width tabs example"
                            className="bg-white text-[#00499F] font-semibold mb-2 flex w-full"
                        >
                            <Tab label="Absensi" {...a11yProps(0)} />
                            <Tab label="Absen Data" {...a11yProps(1)} />
                            <Tab label="Rekap Absen" {...a11yProps(2)} />
                            <Tab label="History Ketidaksesuaian SPL" {...a11yProps(3)} />
                            <Tab label="Riwayat Perubahan Absen" {...a11yProps(4)} />


                            <div className="flex w-full justify-end pr-4">
                                <p className="text-[#6D6C6C] text-sm font-semibold items-center flex ">
                                    {tanggal}
                                </p>
                            </div>
                        </Tabs>
                    </ThemeProvider>
                </AppBar>
                <TabPanel value={value} index={0} dir={theme.direction}>
                    <TableAbsensi />
                </TabPanel>

                <TabPanel value={value} index={1} dir={theme.direction}>
                    <TableAbsenMentah />
                </TabPanel>

                <TabPanel value={value} index={2} dir={theme.direction}>
                    <RekapAbsenHR />
                </TabPanel>

                <TabPanel value={value} index={3} dir={theme.direction}>
                    <HistoryKetidaksesuaianSPL />
                </TabPanel>

                <TabPanel value={value} index={4} dir={theme.direction}>
                    <LogAbsenInOut />
                </TabPanel>
            </Box>
        </>
    );
}
